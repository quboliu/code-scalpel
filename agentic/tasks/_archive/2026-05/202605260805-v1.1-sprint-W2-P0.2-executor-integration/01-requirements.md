# 01-需求分析：W2 · P0.2 Worker.executeJob 接入 incremental 主流程

> task-id：202605260805-v1.1-sprint-W2-P0.2-executor-integration
> 上游：[W1 P0.2 fingerprint baseline](../202605252340-v1.1-sprint-P0.2-fingerprint-baseline/) + kickoff §2.2

---

## 1. 背景

W1 P0.2 已经实施了 fingerprint baseline 的底层基础设施：
- `pkg/worker/lock.go`（acquireProjectLock + heartbeat）
- `pkg/worker/fingerprint.go`（SHA256 + LOAD + decideUpdate）
- `pkg/worker/incremental.go`（saveFingerprintsLoadPatch）
- `internal/models/analysis_run.go` + `project_file_fingerprint.go`（GORM models）
- `internal/config/config.go IncrementalEnabled`（feature flag 默认 false）

但**这些组件没接到 Worker 主流程**——`pkg/worker/worker.go executeJob` 还是 v1.0 全量行为。W1 严守"不动 executeJob"，W2 才接入。

## 2. 目标

- 改 `pkg/worker/worker.go executeJob`：若 `cfg.IncrementalEnabled = true` 走新 incremental 主流程；否则走 v1.0 全量行为
- 实施完整 `AnalyzeWithFingerprint` 主流程（按 ADR-0005 §4.3 + §5）：
  1. pin Postgres conn
  2. acquireProjectLock + startLockHeartbeat
  3. 起 AnalysisRun（pending/pending）
  4. download S3 + extract sandbox
  5. 跑 analyzer
  6. computeFingerprints + LOAD existing → decideUpdate
  7. Skip 路径：bump last_seen_at + mark AnalysisRun (skip, completed)
  8. Full 路径：写 Neo4j + saveFingerprintsLoadPatch + mark (full, completed)
  9. CAS 更新 projects.latest_successful_run_id
  10. defer LIFO: heartbeat cancel → release lock → close conn
- 不引入新功能（PARTIAL_UPDATE 仍推 v1.2）

## 3. 非目标

- 不重做 fingerprint 计算（W1 已实施）
- 不动 ADR-0005（已稳）
- 不做 PARTIAL_UPDATE
- 不动 Neo4j 写入路径细节（W1 P0.1 已接入 SHACL 校验）

## 4. 输入输出

| 输入 |
|---|
| `pkg/worker/worker.go executeJob`（现有全量流程）|
| `pkg/worker/{lock,fingerprint,incremental}.go`（W1 已实施）|
| `internal/models/analysis_run.go`（W1 已实施）|
| `internal/config/config.go IncrementalEnabled`（W1 已实施）|
| `docs/adr/0005-incremental-analysis.md`（实施依据）|

| 输出 |
|---|
| 改 `pkg/worker/worker.go executeJob`：加 `if cfg.IncrementalEnabled` 分支 |
| 新增 `pkg/worker/incremental_executor.go`：`AnalyzeWithFingerprint(ctx, job) error` 完整流程 |
| 改 `pkg/worker/incremental_test.go` 增 e2e 风格测试（sqlmock + neo4j mock）|
| 改 `pkg/worker/worker_test.go` 增 feature flag 切换测试 |

## 5. 约束

- LIFO defer 严守（按 ADR-0005 §4.3 + §4.6）
- CAS 更新 projects.latest_successful_run_id（按 §6.2）
- 空 set GUARD 严守
- Skip 路径**不动 Neo4j**，仅 bump fingerprints last_seen_at
- 不破坏 v1.0：feature flag 关时行为与 v1.0 等价（重要回归点）

## 6. 风险

| 风险 | 缓解 |
|---|---|
| executeJob 改动太大引入 v1.0 回归 | 严守 flag 关时走旧路径；单测覆盖 |
| AnalysisRun 状态机错（如忘记 mark failed）| 测试覆盖错误路径；defer 兜底 |
| heartbeat 失败处理错位 | heartbeat error 不直接 cancel parent；让主流程下次 SQL 触发感知 |
| 两 codex 双模型路径分歧大 | Claude 选优；不行起第三个 codex 任务 |

## 7. 验收

- ✅ `go build ./...` + `go test ./pkg/worker/...`
- ✅ feature flag 关：executeJob 走旧路径，pkg/worker 现有单测全过（v1.0 回归）
- ✅ feature flag 开 + mock：走 incremental 路径，Skip + Full 两条都覆盖
- ✅ CAS 更新 projects 不被旧 run 覆盖
- ✅ defer 路径所有 LIFO cancel/release/close 都被覆盖
- ✅ AnalysisRun 错误路径标 (decision, failed) 正确
