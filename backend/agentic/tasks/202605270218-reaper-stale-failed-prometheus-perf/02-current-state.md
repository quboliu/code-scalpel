# 02 现状分析

## 关键路径

### 队列状态机

```
                        ┌──────────────────────────────────────┐
                        │ Worker.processNextJob                │
                        │  └─ Dequeue (FOR UPDATE SKIP LOCKED) │
                        │     └─ filter: status=pending        │
                        │        AND attempts < MaxAttempts    │
                        │     └─ UPDATE: status=processing,    │
                        │              attempts++, locked_at   │
                        └──────────────────────────────────────┘
                                       ↓
                              [analyze in flight,
                               heartbeat 30s/次]
                                       ↓
                  ┌────────────────────┴────────────────────┐
                  ↓                                         ↓
            正常完成                                   worker 死亡
        MarkSuccess/                              （SIGTERM / OOM /
         MarkFailed                                container restart）
                                                          ↓
                                                  locked_at 不再更新
                                                          ↓
                                              过 LockTimeout=10min
                                                          ↓
                                          RecoveryLoop（tick=RecoveryInterval）
                                                          ↓
                                              ┌───────────────────┐
                                              │ attempts < Max? │
                                              ├───────┬─────────┤
                                              │ Yes   │  No     │
                                              ↓       ↓
                                          重置pending  ★旧代码 SKIP
                                          (走回顶部)   留 limbo ★ BUG
```

### 关键文件

| 文件 | 行号 | 角色 |
| --- | --- | --- |
| `pkg/queue/postgres_queue.go` | 41-90 | `Dequeue`：只 pick `status='pending'` + `attempts < MaxAttempts` |
| `pkg/queue/postgres_queue.go` | 150-167 | `RecoverStaleJobs`（旧）：`attempts < MaxAttempts` 才重置回 pending |
| `pkg/worker/worker.go` | 257-274 | `runRecoveryLoop`：调用 `RecoverStaleJobs` |
| `pkg/worker/worker.go` | 597-608 | `runHeartbeat`：30s 一次 `Heartbeat` 更新 `locked_at` |
| `pkg/analyzer/golang/analyzer.go` | 73-180 | `analyzeWithOpts`：8 个 stage 都有 `AnalysisStageDuration` 直方图 |
| `pkg/analyzer/golang/loader.go` | 35-110 | `LoadPackages`：`go/packages` 加载，已设 `GOWORK=off` |

### 现有 metrics（可观测性）

`pkg/analyzer/golang/analyzer.go` 已对 8 个 stage 都打了 prometheus 直方图：
- `load_packages` / `build_ssa` / `build_callgraph` / `collect`
- `extract_cfg` / `extract_dataflow` / `to_ir` / `enrichment`

Grafana 容器 + Prometheus 容器都运行中，分析完成后可以从 `analysis_stage_duration_seconds` 直接拉到分阶段耗时。

## 已知问题

1. **reaper 漏洞**：见 01-requirements.md 根因分析章节
2. **没有 queue 单测**：`pkg/queue/` 下无 `*_test.go`，目前修复只能靠端到端验证 + 编译通过
3. **worker 退出无 trailing log**：worker 被 SIGTERM 时没有把 in-flight job 的最后状态打印出来，事后排查依赖 PG 状态——不影响本次修复，记入 follow-up

## 调用链

```
DockerCompose --build worker
   ↓ SIGTERM
worker process（goroutine 池）
   ↓ ctx.Done()
所有 in-flight analyze goroutine 立刻退出（不 panic 不打 log）
   ↓
PG 中 job 残留 status=processing, attempts=N
   ↓
新 worker 启动
   ↓
runRecoveryLoop tick
   ↓
RecoverStaleJobs（旧）：attempts<3 → 重置；attempts>=3 → 留 limbo ★
```

## 影响上下游

- 上游（API）：UI 通过 `GET /api/v1/jobs/{id}` 读 `status` 字段，limbo job 永远显示"分析中"——用户感知是 hang
- 下游（profile-card / Space）：依赖 job 完成后的下游 generation_run trigger，limbo job 阻塞整个 project 的下游流程
- 旁路（其它语言）：同一份 reaper 代码也跑在 worker-java-runtime / worker-rust-runtime / generation-worker 里，bug 是跨语言通用的
