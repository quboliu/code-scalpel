# 04-验证：P0.2 fingerprint baseline

> task-id：202605252340-v1.1-sprint-P0.2-fingerprint-baseline
> 完成时间：2026-05-25 23:55
> main HEAD：`b257be9`

---

## 实际验证结果

| 项 | 状态 | 备注 |
|---|---|---|
| `go build ./...` | ✅ | 0 错误 |
| `go test ./internal/models/...` | ✅ | analysis_run_test + project_file_fingerprint_test 全过 |
| `go test ./pkg/worker/...` | ✅ | lock_test + fingerprint_test + incremental_test 全过 |
| `go test ./internal/config/...` | ✅ | config_test 全过（DSN keepalive + IncrementalEnabled）|
| `go vet ./internal/models/... ./pkg/worker/... ./internal/config/...` | ✅ | 0 警告 |
| Codex A (Spark) commit 落盘 + verify | ✅ | 在 worktree feat/v1.1-sprint.P0.2-fingerprint.spark 实施完，sandbox 阻拦 commit，已 cleanup |
| Codex B (GPT-5.5 High) commit 落盘 + verify | ✅ | 同上 |
| **选优**：选 GPT-5.5 High 那份 | ✅ | 见下方 |
| Claude 选优文件 cp 到 main + 单独 commit | ✅ | commit `b257be9` |
| migration up 在 testcontainer / 真 PG 跑过 | ⏳ | 待 sprint W2 开 feature flag 灰度时跑 |
| GORM model schema lint vs SQL | ✅ | GPT-5.5 High 实测发现 ADR 描述与 SQL schema 差异（status / last_seen_at 列不存在；按 SQL 真实字段 graph_write_status / update_decision 实施）|
| feature flag IncrementalEnabled 默认 false | ✅ | 默认值 + config_test 验证 |
| heartbeat 启停单测 | ✅ | lock_test 含 startLockHeartbeat 单测 |
| acquireProjectLock / releaseProjectLock 单测 | ✅ | sqlmock 覆盖 |
| 空 set GUARD reject 单测 | ✅ | incremental_test 覆盖 |
| 合 main 后全局 gate | ✅ | tests/e2e + tests/integration 全过 |

---

## 选优结论

| 维度 | Spark | GPT-5.5 High | 胜出 |
|---|---|---|---|
| GORM model 字段类型 | raw string | **typed const enum (AnalysisRunUpdateDecision / AnalysisRunGraphWriteStatus)** | GPT-5.5 High（编译时防错值）|
| GORM 关联 | 无 foreignKey | **加 Project + Job foreignKey** | GPT-5.5 High |
| 索引命名 | 默认 | **明示（idx_analysis_runs_project_id / uq_analysis_runs_job_id 等）** | GPT-5.5 High |
| Model 单测 | ❌ 没有 | ✅ 两个 model 都有 _test.go | GPT-5.5 High |
| Config 单测 | ❌ 没有 | ✅ config_test.go 含 IncrementalEnabled 默认值 + parsing | GPT-5.5 High |
| 实测 ADR vs SQL 一致性 | ❌ 盲信 ADR | ✅ **主动发现 ADR 描述 status / last_seen_at 列不存在；按 SQL 真实字段实施** | GPT-5.5 High（细致度高）|
| Worker 三个 test 覆盖 | ✅ | ✅ | 持平 |
| 总评 | 最小改动 | **结构更工整 + 测试更全 + 实测更细致** | **GPT-5.5 High** ✅ |

**选 GPT-5.5 High 那份**。

---

## 实际改动文件

| 文件 | 状态 |
|---|---|
| `internal/models/analysis_run.go` | new（含 typed const enum + foreignKey）|
| `internal/models/analysis_run_test.go` | new |
| `internal/models/project_file_fingerprint.go` | new |
| `internal/models/project_file_fingerprint_test.go` | new |
| `internal/config/config.go` | 改：加 IncrementalEnabled + 合并 Claude 已加的 DSN keepalive |
| `internal/config/config_test.go` | new |
| `pkg/worker/lock.go` | new（acquireProjectLock + releaseProjectLock + startLockHeartbeat）|
| `pkg/worker/lock_test.go` | new |
| `pkg/worker/fingerprint.go` | new（SHA256 + LOAD + decideUpdate）|
| `pkg/worker/fingerprint_test.go` | new |
| `pkg/worker/incremental.go` | new（saveFingerprintsLoadPatch 含 GUARD + last_seen_at < started_at）|
| `pkg/worker/incremental_test.go` | new |

---

## 未跑（v1.1 sprint W2 任务）

- ⏳ migration up 在 testcontainer / 真 PG 跑过（验 schema apply 成功）
- ⏳ feature flag 开 → 真 Worker.executeJob 走 incremental 路径（**W2 主任务**：接入 executeJob 主流程）
- ⏳ Heartbeat goroutine 真跑 60s 心跳 → emit metric → 仪表盘可见

这些不在 W1 sub-task 范围（按 03-design.md 约束）。
