# 03-方案设计：Worker fingerprint baseline 双模型并行实施

> task-id：202605252340-v1.1-sprint-P0.2-fingerprint-baseline

---

## 1. 总策略：双 codex 模型 A/B（同 P0.1）

| Track | Worktree | Codex 模型 |
|---|---|---|
| **A (Spark)** | `feat/v1.1-sprint.P0.2-fingerprint.spark` | `gpt-5.3-codex-spark` |
| **B (GPT-5.5 High)** | `feat/v1.1-sprint.P0.2-fingerprint.gpt55h` | 默认（gpt-5.5 + reasoning_effort=high） |

两 worktree 同 main HEAD 起，跑同一 prompt + 同一文件清单。Claude 端 diff + 选优 + 合 main。

## 2. 文件落点清单（codex 共同任务）

### 2.1 GORM model（按 migration SQL）

`internal/models/analysis_run.go`：
- 字段全部对应 SQL `analysis_runs` 表
- 含 status enum / fingerprints_saved_at / completed_at / job_id（用 uuid.UUID）
- `TableName() string { return "analysis_runs" }`

`internal/models/project_file_fingerprint.go`：
- 字段全部对应 SQL `project_file_fingerprints` 表
- 含 project_id / file_path / language / content_hash / last_seen_at / last_analyzed_at / last_analyzed_run
- 唯一约束 `(project_id, file_path)` 通过 gorm tag 表达

### 2.2 锁机制 `pkg/worker/lock.go`

按 ADR-0005 §4.2 + §4.6 实施：

```go
// projectAdvisoryLockKeys 把 UUID 压成两个 int64
func projectAdvisoryLockKeys(projectID uuid.UUID) (int64, int64)

// acquireProjectLock 在 pinned conn 上 acquire session-level lock
func (w *Worker) acquireProjectLock(ctx context.Context, conn *sql.Conn, projectID uuid.UUID) error

// releaseProjectLock 释放（必须同一 conn）
func (w *Worker) releaseProjectLock(ctx context.Context, conn *sql.Conn, projectID uuid.UUID) error

// startLockHeartbeat 启动心跳 goroutine（60s SELECT 1）+ emit metric
func (w *Worker) startLockHeartbeat(parent context.Context, conn *sql.Conn, projectID uuid.UUID) context.CancelFunc
```

### 2.3 Fingerprint 计算 `pkg/worker/fingerprint.go`

按路线书 §3：
- `computeFingerprint(filePath string, content []byte) (string, error)`：content_hash = SHA256(content)
- `loadExistingFingerprints(ctx, tx, projectID) (map[string]*models.ProjectFileFingerprint, error)`：从 PG LOAD
- `decideUpdate(existing, newFps) UpdateDecision`：return Skip / Full

### 2.4 LOAD-PATCH-SAVE `pkg/worker/incremental.go`

按 ADR-0005 §5.2（修后版本）：

```go
func (w *Worker) saveFingerprintsLoadPatch(
    ctx context.Context,
    tx *gorm.DB,
    run *models.AnalysisRun,
    projectID uuid.UUID,
    existing map[string]*models.ProjectFileFingerprint,
    newFps map[string]*models.ProjectFileFingerprint,
) error {
    // GUARD #1: 空 set
    // PATCH: UPSERT newFps（last_seen_at = now）
    // DELETE: last_seen_at < run.StartedAt（不再用 NOT IN）
}
```

### 2.5 Feature flag

在 `internal/config/*`（找最合适的现有 config struct）加：
```go
type Config struct {
    // ...
    IncrementalEnabled bool `mapstructure:"incremental_enabled" default:"false"`
}
```

env var `CS_INCREMENTAL_ENABLED=true` 开启。

### 2.6 单测

每个 `*.go` 配 `*_test.go`：
- lock: acquire / release / wrong-conn release 失败 / heartbeat 启停
- fingerprint: hash / decideUpdate Skip/Full
- incremental: 空 set GUARD reject / UPSERT 正确 / last_seen_at < started_at DELETE

复杂 SQL 路径用 sqlmock 或 testcontainer Postgres（如果起得来）。最小测试用 sqlmock。

## 3. Claude 端任务（A/B 之外）

| 子项 | 内容 | 验收 |
|---|---|---|
| DSN keepalive 参数加入 | `internal/database/connection.go` 加 `keepalives=1&keepalives_idle=60&keepalives_interval=10&keepalives_count=3` | DSN 生成测试通过 |
| Verify GORM model schema 与 migration SQL 1:1 | 写一个轻量测试 verify struct tag vs SQL column | 测试通过 |
| 跑 migration up 在 testcontainer Postgres | `make migrate-up`（如存在）/ 手动 psql | 表创建成功 |

## 4. 选优合并标准

按 P0.1 同样的标准：覆盖完整性 / 测试质量 / 代码风格 / 不破坏。倾向 spark 那份（更专注代码）。

## 5. W1 时间预算

| 步 | 主体 | 估时 |
|---|---|---|
| D1 上午 | Claude 文档落盘 + 派 codex 双跑 + DSN keepalive | ~1h |
| D1 下午 | codex A + B 实施跑 background；Claude 同步 schema lint | ~2h |
| D2 上午 | codex 完成 → Claude 跑 verify（build/test） | ~1h |
| D2 下午 | diff A vs B + 选优 + 合 main | ~1h |
| D3 | merge + 全局 gate + 收尾 | ~1h |

预计 P0.2 端到端 2-3 个工作日（与 P0.1 并行）。

## 6. 风险点

| 风险 | 缓解 |
|---|---|
| Postgres testcontainer 不可用 | 用 sqlmock 替代；最低单测仍可写 |
| GORM tag 与 SQL schema 字段名不一致（如 `last_seen_at` vs `LastSeenAt`）| 写一个 schema lint 测试 |
| heartbeat 实现忘记用 pinned conn | 单测覆盖："心跳走了别的 conn 会怎样" |
| 两 codex 双跑结果分歧 | Claude 选优；不行起第三个 codex |
| W2 接 executeJob 时本 sub-task 接口签名要再改 | ADR-0005 已定接口；W1 严守签名不变 |
