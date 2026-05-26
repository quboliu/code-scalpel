# 02-现状分析：Worker 增量实施现状（W1 启动点）

> task-id：202605252340-v1.1-sprint-P0.2-fingerprint-baseline
> main HEAD：`910f3db`

---

## 1. 已落地的设计

| 文档 | 状态 |
|---|---|
| ADR-0005（v0.2.0 含 §4.6 TCP keepalive）| ✅ |
| `internal/database/migrations/v1.1_fingerprints.sql` | ✅ |
| `pkg/worker/incremental_design.md`（11 节路线书）| ✅ |

## 2. 已落地的代码

- `internal/models/project.go`：`Project.ID uuid.UUID`（已有）
- `internal/models/generation_run.go`：`SourceFingerprint`（codeset 级，与本 task 无关）
- `pkg/worker/worker.go:executeJob`：现有全量流程（W2 才接 fingerprint，本 sub-task 不动）

## 3. 未落地的部分（W1 任务）

| 项 | 文件 | 来源 |
|---|---|---|
| `AnalysisRun` GORM model | `internal/models/analysis_run.go`（新）| migration SQL `analysis_runs` 表 |
| `ProjectFileFingerprint` GORM model | `internal/models/project_file_fingerprint.go`（新）| migration SQL `project_file_fingerprints` 表 |
| `acquireProjectLock` + `releaseProjectLock` | `pkg/worker/lock.go`（新）| ADR-0005 §4.2 |
| `startLockHeartbeat` goroutine | 同上 | ADR-0005 §4.6 |
| Fingerprint 计算 + LOAD existing | `pkg/worker/fingerprint.go`（新）| 路线书 §3 |
| `saveFingerprintsLoadPatch` | `pkg/worker/incremental.go`（新）| ADR-0005 §5.2 |
| Feature flag `IncrementalEnabled` | `internal/config/*`（找最合适的现有 config 文件加 field）| - |

## 4. 依赖

- Postgres 已经在 docker-compose stack；migration SQL 已经写好可直接 apply
- GORM v2 已在 `go.mod`
- `internal/database/connection.go` 已有 DSN builder（需要加 keepalive 参数 by ADR-0005 §4.6.1）
- `pkg/metrics/*` 用于 emit `codescalpel_project_lock_*` 系列指标（v1.1 catalog §4.0 新增）

## 5. 与 P0.1 / W2 的关系

- P0.1 词表完整接入与本 task **不交叉**（两条独立的写入路径）
- W2 才把本 task 实施的 lock + fingerprint + savePatch **接到** Worker.executeJob 主流程（feature flag 灰度开）
- 本 task 仅落"基础设施" + 单测；不动 executeJob
