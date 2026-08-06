# 01-需求分析：v1.1 sprint W1 · P0.2 Worker 增量 baseline

> task-id：202605252340-v1.1-sprint-P0.2-fingerprint-baseline
> 上游：[202605252330-v1.1-sprint-kickoff](../202605252330-v1.1-sprint-kickoff/) §2.1

---

## 1. 背景

v1.1 P0.2 的设计阶段（task `202605251153-v1.1-p0-foundation`）已经完成 ADR-0005（含 r3 fix 修后版本，含 §4.6 TCP keepalive + heartbeat），实施代码骨架（migration SQL + 路线书）已落，但**核心 Go 实施未开始**：

- ✅ `internal/database/migrations/v1.1_fingerprints.sql`（schema 完整）
- ✅ `pkg/worker/incremental_design.md`（路线书 240 行）
- ✅ ADR-0005 各章节（含 saveFingerprintsLoadPatch 伪代码 + acquireProjectLock + heartbeat）
- ❌ **GORM model 未创建**（`internal/models/analysis_run.go`、`project_file_fingerprint.go`）
- ❌ **Go 实施未开始**（`pkg/worker/lock.go`、`pkg/worker/fingerprint.go`、`pkg/worker/incremental.go`）
- ❌ **feature flag `IncrementalEnabled` 未加**
- ❌ **单测未写**

W1.P0.2 把 ADR-0005 的设计真正变成跑得起来的 Go 代码 + 灰度 flag。

## 2. 目标

- 落地 GORM model：按 migration SQL schema 创建 `analysis_run.go` + `project_file_fingerprint.go`
- 实施 `pkg/worker/lock.go`：acquireProjectLock + releaseProjectLock + startLockHeartbeat（按 ADR-0005 §4.2-4.6）
- 实施 `pkg/worker/fingerprint.go`：fingerprint 计算 + LOAD existing + 决策 skip/full
- 实施 `pkg/worker/incremental.go`：saveFingerprintsLoadPatch（按 ADR-0005 §5.2，含 last_seen_at < started_at GUARD）
- 加 feature flag `IncrementalEnabled`（默认 false，W2 灰度）
- 单测覆盖：lock acquire/release / heartbeat 失败 / fingerprint 决策 / save 空集 GUARD

## 3. 非目标

- 不接 Worker `executeJob` 主流程（W2 任务）
- 不跑真实 e2e（依赖 P0.1 完成）
- 不做 PARTIAL_UPDATE（v1.2 范围）

## 4. 输入输出

| 输入 |
|---|
| `docs/adr/0005-incremental-analysis.md`（v0.2.0，含 §4.6） |
| `internal/database/migrations/v1.1_fingerprints.sql`（schema） |
| `pkg/worker/incremental_design.md`（路线书） |
| `pkg/worker/worker.go`（现有 executeJob 流程，仅引用不改） |
| `internal/config/*`（feature flag 落点） |

| 输出 |
|---|
| `internal/models/analysis_run.go`（新）|
| `internal/models/project_file_fingerprint.go`（新）|
| `pkg/worker/lock.go`（新）|
| `pkg/worker/fingerprint.go`（新）|
| `pkg/worker/incremental.go`（新，含 saveFingerprintsLoadPatch）|
| `internal/config/*` 加 `IncrementalEnabled` flag |
| 各 `_test.go` 单测 |

## 5. 影响

- `internal/models/*`：新增 2 个 model
- `pkg/worker/*`：新增 3 文件
- `internal/config/*`：feature flag 加一项
- `internal/database/migrations/v1.1_fingerprints.sql`：不动（schema 已定）
- `pkg/worker/worker.go`：**不动**（W1 不接 executeJob，留 W2）

## 6. 约束

- LOAD-PATCH-SAVE 顺序严守（按 ADR-0005 §5）
- 空 set GUARD（UA #152 根因）—— existing>0 但 newFps==0 必须拒绝
- LIFO defer：close → release → hbCancel（按 ADR-0005 §4.3）
- heartbeat 必须用 pinned conn（同 acquire 的 conn）
- 单测覆盖核心错误路径

## 7. 风险

| 风险 | 缓解 |
|---|---|
| Postgres testcontainer 起不来 | 改用 mock `*sql.Conn`；advisory_lock 路径用 mock DB |
| GORM model schema 与 migration SQL 漂移 | 单测验 schema 字段一一对应；CI 加 lint |
| heartbeat goroutine 泄露 | 单测覆盖：hbCancel 必须能停 ticker |
| 两 codex 模型实现风格分歧 | Claude 端 diff + 选优 |

## 8. 验收

- ✅ `go build ./...` 通过
- ✅ `go test ./internal/models/... ./pkg/worker/...` 通过
- ✅ `go vet` 通过
- ✅ Codex A (spark) + Codex B (gpt55h) 双 worktree 都跑通
- ✅ Claude 选优 / 合并后 commit 落 main
- ✅ `feature flag IncrementalEnabled` 默认 false 不影响 v1.0 行为
- ✅ 双家 review（codex r5 + agy r5）留 MVP gate 一起跑（本 sub-task 不强制）
