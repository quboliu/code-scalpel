# 02-现状分析：Worker.executeJob 接入前现状

> task-id：202605260805-v1.1-sprint-W2-P0.2-executor-integration
> main HEAD：`dadcf8c`

---

## 1. 已落地

| 项 | 文件 | 状态 |
|---|---|---|
| Lock + heartbeat | `pkg/worker/lock.go` + `_test.go` | ✅ |
| Fingerprint + decideUpdate | `pkg/worker/fingerprint.go` + `_test.go` | ✅ |
| LOAD-PATCH-SAVE | `pkg/worker/incremental.go` + `_test.go` | ✅ |
| GORM models | `internal/models/analysis_run.go` + `project_file_fingerprint.go` + 单测 | ✅ |
| Feature flag | `internal/config/config.go IncrementalEnabled` | ✅ 默认 false |
| DSN keepalive | `internal/config/config.go DSN()` | ✅ |

## 2. 未接入（W2 任务）

| 项 | 文件 | 描述 |
|---|---|---|
| executeJob 入口 | `pkg/worker/worker.go executeJob` | 仍是 v1.0 全量 |
| `AnalyzeWithFingerprint` | （新文件 `pkg/worker/incremental_executor.go`）| 不存在 |
| CAS 更新 projects.latest_successful_run_id | 应用层（按 ADR-0005 §6.2）| 未实现 |
| Worker e2e + feature flag 切换 test | `pkg/worker/worker_test.go` | 未补 |

## 3. 现有 executeJob 路径（v1.0）

简化版：
```go
func (w *Worker) executeJob(ctx context.Context, job *models.Job) error {
    // 1. 下载 S3 zip → sandbox extract
    // 2. 跑 language analyzer → IR
    // 3. neo4jClient.WriteIRIncremental(ctx, projectID, ir)
    // 4. 写 generation_runs metadata
}
```

W2 要在 step 1 之前加：
```go
if cfg.IncrementalEnabled {
    return w.AnalyzeWithFingerprint(ctx, job)
}
// else 走旧路径
```

`AnalyzeWithFingerprint` 实施按 ADR-0005 §4.3 + §5.3 完整状态机。
