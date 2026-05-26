# ADR-0005：Worker 增量基线（v1.1 P0.2）

- 状态：Proposed
- 日期：2026-05-25
- 决策范围：v1.1 P0.2
- 关联：`docs/research/v1.1-rd-guidance.md` §1.7 / §3 / 附录 B/E/F、`docs/research/reference-understand-anything-research.md` §7.5-7.6
- 评审纪录：Codex 第一轮 / 第二轮反馈共 5 个 blocker + 多个 nit，本 ADR 已逐条落地
- 推延项：v1.2 `PARTIAL_UPDATE` + file-scoped patch writer（参见 §13）

> 新加坡中文文档。所有英文术语仅作必要补充。

---

## 1. 问题陈述与 v1.1 范围

### 1.1 问题陈述

Code Scalpel 当前 Worker（`pkg/worker/worker.go:546-655 executeJob`）每次接到 Job 都会执行下列完整流程：

1. 从 S3 下载源码 zip
2. 解压到 sandbox 临时目录
3. 调用语言 analyzer 全量扫描
4. 走 `Client.WriteIRIncremental`（`pkg/graph/neo4j/writer.go:67`）把 IR 写入 Neo4j
   - phase 1：MERGE 节点
   - phase 2：**删除全项目 active 边后重建**
   - phase 3：把本轮未触达节点 mark 为 `:Deleted`
5. 写 snapshot 元数据

存在的成本：

- 即便 0 个文件变化，整套流程也会重跑 analyzer + Neo4j 三相位写入
- 大仓 analyze 主要耗时分布在 analyzer（Go SSA load + 多 package build），其次是 Neo4j 写入
- Worker 之间没有项目级互斥，多个 Worker 同时跑同项目会互相覆盖 graph
- `internal/models/generation_run.go:31` 已有 `SourceFingerprint`，但只是 codeset 级单 hash，无法做"哪些文件变了"的判断

### 1.2 v1.1 范围

**做**：

- 文件级 `content_hash` 基线
- 决策两档：所有文件未变 → `UpdateSkip`；任意文件变化 → `UpdateFull`
- 项目级互斥锁（session-level advisory lock）
- 跨库（Postgres + Neo4j）的状态机（`analysis_runs`）+ CAS 防覆盖

**不做（推 v1.2）**：

- `PARTIAL_UPDATE`（仅写改动文件的子图）—— 现有 `WriteIRIncremental` 会"删全项目 active 边 + mark 未触达 node 为 Deleted"，PARTIAL 路径必须先有 file-scoped patch writer，工作量大、风险高
- `public_api_hash` / `dependency_graph_hash` 这两段更细的 hash —— Codex r2 指出"v1.1 算了不用是浪费"，等 P1.3 真做 PARTIAL 时再 ALTER TABLE 加列
- COSMETIC 中间档（格式化改动不影响结构）—— v1.1 只用两档 NONE / CHANGED；引入 COSMETIC 需要结构解析，与 content_hash 的简洁性不兼容

### 1.3 v1.2 推延项概览

- `PARTIAL_UPDATE`：基于 file_path 的 patch writer，只删 / 重建受影响子图
- 三段 hash（content / public_api / dependency_graph）：支持 STRUCTURAL 与 COSMETIC 区分
- `affected` API：把变化文件传播到 CI / IDE
- COSMETIC 档：格式化、注释等改动跳过结构重分析

### 1.4 收益预估（已修订）

Codex r1 原"60-80% Worker 耗时下降"被指出过乐观。本 ADR 终稿：

- **零变化二次分析（UpdateSkip）路径**：单次端到端 < 5 秒（前提：文件已枚举、源码已在本地；S3 下载、zip 解压、文件枚举不算在内）
- **真实平均下降 30-50%**：取决于 Worker 哪一阶段最耗时。Go SSA 即便决策 SKIP 也省不掉 load/build；真正大收益要等 v1.2 PARTIAL_UPDATE
- v1.1 主要收益场景：用户多次触发同项目分析（rebuild / 触发新 generation run），零变化路径快速返回

---

## 2. 数据模型设计

### 2.1 设计要点（吸收 Codex r1+r2 反馈）

| Codex 反馈 | 处置 |
|---|---|
| `codeset_id BIGINT` 类型错（实际是 `Project.ID uuid.UUID`）| ✅ 全部改 `project_id UUID REFERENCES projects(id) ON DELETE CASCADE` |
| `structure_hash` 太粗 | ✅ 原计划拆 3 段，本 ADR 进一步**只保留 content_hash**（v1.1 不消费的不算）|
| public/dependency hash 算了不用是浪费 | ✅ v1.1 不算不存；推 P1.3 时再 ALTER TABLE |
| 跨库 transaction 不可行 | ✅ 引入 `analysis_runs` 状态机 + Postgres 单库 LOAD-PATCH-SAVE |
| `analysis_runs` 缺 `job_id` 关联（B3 blocker）| ✅ 加 `job_id UUID REFERENCES jobs(id) ON DELETE CASCADE` + `UNIQUE (job_id)`，挂到现有 jobs 表，**不让一个状态分裂到两张表** |
| 旧 run 可能覆盖新 run 的 latest_successful（A8 blocker）| ✅ `projects` 加 `latest_successful_run_id` 列 + CAS update SQL |
| advisory `xact_lock` 长期占连接池（B2 blocker）| ✅ 改用 session-level `pg_advisory_lock`，详见 §4 |

### 2.2 `project_file_fingerprints` 表

**核心约束**：唯一键 `(project_id, file_path)`，作为本轮与上轮比对的锚点。

```sql
CREATE TABLE project_file_fingerprints (
    id                BIGSERIAL PRIMARY KEY,
    project_id        UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    file_path         TEXT NOT NULL,
    language          VARCHAR(20) NOT NULL,
    content_hash      CHAR(64) NOT NULL,              -- SHA-256 of raw bytes, hex
    last_analyzed_at  TIMESTAMPTZ NOT NULL,
    last_analyzed_run UUID NOT NULL REFERENCES analysis_runs(id) ON DELETE RESTRICT,
    last_seen_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    schema_version    INT NOT NULL DEFAULT 1,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (project_id, file_path)
);

CREATE INDEX idx_fingerprints_project ON project_file_fingerprints(project_id);
CREATE INDEX idx_fingerprints_run     ON project_file_fingerprints(last_analyzed_run);
```

字段含义：

| 字段 | 含义 |
|---|---|
| `content_hash` | SHA-256(raw_bytes)。**v1.1 唯一用于决策的 hash**。不在算法层做 normalize（保持简洁、可复现） |
| `last_analyzed_at` | 本 fingerprint 写入时间（基线时间） |
| `last_analyzed_run` | 产生本基线的 `analysis_runs.id`。用于审计"哪一 run 建的基线" |
| `last_seen_at` | 上次"被本项目扫到"的时间。**与 last_analyzed_at 解耦**：UpdateSkip 时只 bump 这个字段，不动 `last_analyzed_at` |
| `schema_version` | fingerprint 表 schema 版本。schema_version 升级时强制走 FULL 重建（如未来加 public_api_hash） |

**为什么 `last_seen_at` 与 `last_analyzed_at` 拆开**：UA 调研报告 #153 警示——文件被 `.understandignore` 排除后，下一轮看不见就被误判 STRUCTURAL。本 ADR 引入 `last_seen_at` 后，识别"文件已删除"用 `last_seen_at < 本 run started_at`，更稳。

**GORM 模型**（按 `internal/models/*.go` 现有风格）：

```go
package models

import (
    "time"
    "github.com/google/uuid"
)

// ProjectFileFingerprint 保存项目内单文件的 content hash 基线。
//
// v1.1 P0.2 引入，唯一作用是支持 unchanged-skip 决策。
// public_api_hash / dependency_graph_hash 推 P1.3 时再加列。
type ProjectFileFingerprint struct {
    ID              int64     `gorm:"primaryKey;autoIncrement" json:"id"`
    ProjectID       uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_fingerprint_unique,priority:1" json:"project_id"`
    Project         Project   `gorm:"foreignKey:ProjectID" json:"-"`
    FilePath        string    `gorm:"type:text;not null;uniqueIndex:idx_fingerprint_unique,priority:2" json:"file_path"`
    Language        string    `gorm:"size:20;not null" json:"language"`
    ContentHash     string    `gorm:"type:char(64);not null" json:"content_hash"`
    LastAnalyzedAt  time.Time `gorm:"not null" json:"last_analyzed_at"`
    LastAnalyzedRun uuid.UUID `gorm:"type:uuid;not null;index" json:"last_analyzed_run"`
    LastSeenAt      time.Time `gorm:"not null;default:now()" json:"last_seen_at"`
    SchemaVersion   int       `gorm:"not null;default:1" json:"schema_version"`
    CreatedAt       time.Time `json:"created_at"`
    UpdatedAt       time.Time `json:"updated_at"`
}

func (ProjectFileFingerprint) TableName() string {
    return "project_file_fingerprints"
}
```

### 2.3 `analysis_runs` 表（Codex r2 关键修订）

```sql
CREATE TABLE analysis_runs (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id            UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    job_id                UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    source_version        VARCHAR(128) NOT NULL,            -- commit hash / zip checksum / 触发版本
    update_decision       VARCHAR(16) NOT NULL DEFAULT 'pending',  -- pending | skip | full
    graph_write_status    VARCHAR(16) NOT NULL DEFAULT 'pending',  -- pending | in_progress | completed | failed
    started_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at          TIMESTAMPTZ,
    fingerprints_saved_at TIMESTAMPTZ,
    error_message         TEXT,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (job_id),

    CONSTRAINT chk_update_decision CHECK (
        update_decision IN ('pending', 'skip', 'full')
    ),
    CONSTRAINT chk_graph_write_status CHECK (
        graph_write_status IN ('pending', 'in_progress', 'completed', 'failed')
    ),
    -- 关键纪律：fingerprints 必须先于 completion 保存（避坑 UA #153）
    CONSTRAINT chk_fingerprints_before_completion CHECK (
        completed_at IS NULL
        OR fingerprints_saved_at IS NULL
        OR fingerprints_saved_at <= completed_at
    )
);

CREATE INDEX idx_analysis_runs_project_id ON analysis_runs(project_id);
CREATE INDEX idx_analysis_runs_job_id     ON analysis_runs(job_id);
CREATE INDEX idx_analysis_runs_status     ON analysis_runs(graph_write_status);
```

字段说明：

| 字段 | 含义 |
|---|---|
| `job_id` | **必填**且唯一。每个 `analysis_run` 1:1 对应一个 `jobs` 行，**不存在 jobs 之外的孤立 run**，避免"两个状态源"（Codex B3 blocker 处置）|
| `source_version` | 本 run 对应的源代码版本（commit hash / zip checksum），便于事后回溯 |
| `update_decision` | `pending` → `skip` 或 `full`。**pending 是兜底**，正常情况决策一定会落地 |
| `graph_write_status` | Neo4j 写入侧的状态机；与 Postgres 侧的 fingerprint 落盘分离 |
| `fingerprints_saved_at` | fingerprints 落盘时间。**必须 <= `completed_at`**（CHECK 约束物理保证）|
| `error_message` | 失败时的可读原因 |

**GORM 模型**：

```go
package models

import (
    "time"
    "github.com/google/uuid"
)

// UpdateDecision v1.1 范围内只有两档：skip / full。
type UpdateDecision string

const (
    UpdateDecisionPending UpdateDecision = "pending"
    UpdateDecisionSkip    UpdateDecision = "skip"
    UpdateDecisionFull    UpdateDecision = "full"
)

// GraphWriteStatus 跟踪 Neo4j 侧的写入状态。
type GraphWriteStatus string

const (
    GraphWriteStatusPending    GraphWriteStatus = "pending"
    GraphWriteStatusInProgress GraphWriteStatus = "in_progress"
    GraphWriteStatusCompleted  GraphWriteStatus = "completed"
    GraphWriteStatusFailed     GraphWriteStatus = "failed"
)

// AnalysisRun 是一次 Worker 分析的状态机记录，挂到 jobs 表（1:1）。
//
// 设计要点（吸收 Codex r2 B3 反馈）：
//   - 必须有 job_id，UNIQUE 约束保证不会有"无主"run
//   - fingerprints_saved_at 必须 <= completed_at（DB 层 CHECK 约束）
//   - 不跨库 transaction：Postgres 单库写 fingerprint，Neo4j 独立写
type AnalysisRun struct {
    ID                  uuid.UUID         `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
    ProjectID           uuid.UUID         `gorm:"type:uuid;not null;index" json:"project_id"`
    Project             Project           `gorm:"foreignKey:ProjectID" json:"-"`
    JobID               uuid.UUID         `gorm:"type:uuid;not null;uniqueIndex" json:"job_id"`
    Job                 Job               `gorm:"foreignKey:JobID" json:"-"`
    SourceVersion       string            `gorm:"size:128;not null" json:"source_version"`
    UpdateDecision      UpdateDecision    `gorm:"size:16;not null;default:'pending'" json:"update_decision"`
    GraphWriteStatus    GraphWriteStatus  `gorm:"size:16;not null;default:'pending';index" json:"graph_write_status"`
    StartedAt           time.Time         `gorm:"not null;default:now()" json:"started_at"`
    CompletedAt         *time.Time        `json:"completed_at,omitempty"`
    FingerprintsSavedAt *time.Time        `json:"fingerprints_saved_at,omitempty"`
    ErrorMessage        string            `gorm:"type:text" json:"error_message,omitempty"`
    CreatedAt           time.Time         `json:"created_at"`
    UpdatedAt           time.Time         `json:"updated_at"`
}

func (AnalysisRun) TableName() string {
    return "analysis_runs"
}

// IsTerminal returns true if the run reached a terminal Neo4j-side state.
func (r *AnalysisRun) IsTerminal() bool {
    return r.GraphWriteStatus == GraphWriteStatusCompleted ||
        r.GraphWriteStatus == GraphWriteStatusFailed
}
```

### 2.4 `projects` 表新增列

为了防止"旧 run 后完成时覆盖新 run 已设的 latest_successful"，引入两列 + CAS 写入：

```sql
ALTER TABLE projects
    ADD COLUMN latest_successful_run_id      UUID REFERENCES analysis_runs(id) ON DELETE SET NULL,
    ADD COLUMN latest_successful_completed_at TIMESTAMPTZ;

CREATE INDEX idx_projects_latest_successful_run ON projects(latest_successful_run_id);
```

**CAS update SQL**（**不允许直接 UPDATE 覆盖**）：

```sql
UPDATE projects
SET    latest_successful_run_id       = $new_run_id,
       latest_successful_completed_at = $new_completed_at,
       updated_at                     = NOW()
WHERE  id = $project_id
  AND  (
       latest_successful_completed_at IS NULL
       OR latest_successful_completed_at < $new_completed_at
  );
```

**Go 调用**：

```go
res := db.Exec(`
    UPDATE projects
    SET latest_successful_run_id = ?, latest_successful_completed_at = ?, updated_at = NOW()
    WHERE id = ? AND (latest_successful_completed_at IS NULL OR latest_successful_completed_at < ?)
`, runID, completedAt, projectID, completedAt)
if res.RowsAffected == 0 {
    // 不是错误，是 CAS 失败：说明已经有更新的成功 run 写入了
    logger.Info("CAS skipped: latest_successful already newer", "project_id", projectID, "this_run", runID)
}
```

`RowsAffected == 0` 不报错——它代表"已经有更新的 run 抢先了"，符合预期；只 log 不抛错。

---

## 3. 决策算法

### 3.1 ChangeLevel 两档（v1.1）

```go
type ChangeLevel string

const (
    ChangeLevelNone    ChangeLevel = "none"     // content_hash 同
    ChangeLevelChanged ChangeLevel = "changed"  // content_hash 不同 / 新增文件
)
```

UA 原型有第三档 `COSMETIC`（hash 变但结构未变），v1.1 不引入。理由：

- COSMETIC 需要结构解析才能判断（AST diff / public symbol diff），与 content_hash 的"单 hash 决策"简洁性冲突
- v1.1 即便 COSMETIC 改动也走 FULL，性能损失不大（FULL 路径无论如何要算 analyzer）

### 3.2 UpdateDecision 两档

```go
func DecideUpdate(changes map[string]ChangeLevel) UpdateDecision {
    for _, lvl := range changes {
        if lvl == ChangeLevelChanged {
            return UpdateDecisionFull
        }
    }
    return UpdateDecisionSkip
}
```

`UpdateDecisionSkip` → Worker 不下游、不动 Neo4j、只 bump fingerprints 的 `last_seen_at`。
`UpdateDecisionFull` → 沿用现有 `executeJob` 全量路径（含 `WriteIRIncremental`）。

### 3.3 单文件分类伪代码

```go
// ClassifyFile 给单个文件一个 ChangeLevel 标签。
//
// 输入：
//   - newFp: 本轮重新计算的 fingerprint（包含 content_hash）
//   - existing: 上轮 (project_id, file_path) 对应的 fingerprint，nil 表示"上轮没见过"
//
// 注意：existing == nil 时返回 Changed（视为新增文件）。
func ClassifyFile(newFp, existing *FileFingerprint) ChangeLevel {
    if existing == nil {
        return ChangeLevelChanged  // 新文件
    }
    if newFp.ContentHash != existing.ContentHash {
        return ChangeLevelChanged
    }
    return ChangeLevelNone
}
```

### 3.4 边界情况

| 情景 | v1.1 处理 |
|---|---|
| **文件被删除**（上轮有 fingerprint、本轮源码扫描中不存在） | 视为 CHANGED → UpdateFull。在 §3.5 详述 |
| **文件被重命名** | 旧 path 视为 deleted、新 path 视为 added，两边都触发 CHANGED |
| **文件被新增**（fingerprint 表查不到）| ChangeLevelChanged |
| **空项目首次分析** | existing 为空集 → 0 个 CHANGED → 0 个 NONE → **特判走 UpdateFull**，建基线 |
| **schema_version 升级** | 启动期检查：若任一 fingerprint 的 `schema_version != 当前版本`，本轮强制走 FULL，全量重建基线 |
| **被 sandbox 排除的文件**（如 vendored）| 不进入 fingerprint 计算，但**也不会从 fingerprint 表删除**（依赖 `last_seen_at` 老化清理）|
| **文件大小变 0**（被清空）| ContentHash 是 SHA-256("")，与上次不同 → CHANGED |
| **同一文件 path 但不同 language**（极少见）| `language` 字段变化也视为 CHANGED |

### 3.5 文件被删除的检测

```go
// DetectDeletions 返回上轮存在但本轮源码扫描中没有的 file_path 列表。
//
// 注意：本函数不修改 fingerprint 表。删除的 fingerprint 由本 run 走 FULL 路径
//      后的 LOAD-PATCH-SAVE 阶段统一处理（清除上轮存在但本轮不在 newFps 的行）。
func DetectDeletions(existing, newFps map[string]*FileFingerprint) []string {
    var deleted []string
    for path := range existing {
        if _, ok := newFps[path]; !ok {
            deleted = append(deleted, path)
        }
    }
    return deleted
}

// UpdateDecisionFor 在 ClassifyFile 之外，单独把"有 deletion"也升级为 Full。
func UpdateDecisionFor(changes map[string]ChangeLevel, deletions []string) UpdateDecision {
    if len(deletions) > 0 {
        return UpdateDecisionFull
    }
    return DecideUpdate(changes)
}
```

**v1.1 决策**：任意文件被删 → UpdateFull。理由：v1.1 没有 file-scoped patch writer，必须全量重写 graph 才能让 Neo4j 把已删文件的 nodes 标记为 `:Deleted`（依靠现有 `WriteIRIncremental` phase 3）。

### 3.6 文件重命名识别

**v1.1 不专门做重命名识别**——视为"旧 path 删 + 新 path 新增"，两边都触发 CHANGED，结果上等同于 UpdateFull。

理由：

- 真做重命名识别需要 content-based fuzzy match（jaccard / minhash），成本高、对 v1.1 收益小
- UpdateFull 路径会重建 graph，重命名本身能被 Neo4j 端正确处理（旧 path 的 nodes 在 phase 3 被 mark `:Deleted`，新 path 的 nodes phase 1 被新建）

v1.2 PARTIAL_UPDATE 上来后才有动力做重命名识别（否则会误删不该删的子图）。

---

## 4. 锁机制（Codex r2 B2 blocker 关键修订）

### 4.1 为什么不能用 `pg_advisory_xact_lock`

Codex r2 B2 指出：

- 分析全程跨越 Postgres + Neo4j 多段（download → analyze → Neo4j write → Postgres LOAD-PATCH-SAVE）
- 如果用 `pg_advisory_xact_lock`，必须开一个 Postgres 事务并**全程持有连接**，整个 Worker 跑完才能 COMMIT
- 该事务持有时间 = analyzer 耗时 + Neo4j 写入耗时（典型 30s ~ 数分钟），会拖垮连接池

### 4.2 session-level advisory lock + 双 key 防碰撞

**正确做法**：

```go
import (
    "encoding/binary"
    "hash/fnv"
)

// projectAdvisoryLockKeys 把 UUID 压成两个 int64（PG advisory lock 用双 key 模式）。
//
// pg_advisory_lock(int8, int8) 接受两个 64 位 key，碰撞空间是 2^128，比单 hashtext 安全得多。
// hashtext 是 int4，碰撞空间 2^32，在百万 project 量级会出现碰撞。
func projectAdvisoryLockKeys(projectID uuid.UUID) (int64, int64) {
    raw := projectID[:]  // 16 字节
    hi := int64(binary.BigEndian.Uint64(raw[0:8]))
    lo := int64(binary.BigEndian.Uint64(raw[8:16]))
    return hi, lo
}

// acquireProjectLock 在当前 session（pgx 连接）上拿一个 session-level advisory lock。
//
// 必须配合 defer releaseProjectLock 使用，否则 Worker 异常退出会留下永久 dead lock。
//
// 注意：必须是同一个 pgx 连接 acquire 和 release —— GORM 默认连接池，必须手动 pin 连接。
func (w *Worker) acquireProjectLock(ctx context.Context, conn *sql.Conn, projectID uuid.UUID) error {
    hi, lo := projectAdvisoryLockKeys(projectID)
    // pg_advisory_lock blocks until acquired（与 pg_try_advisory_lock 的非阻塞版本相对）。
    _, err := conn.ExecContext(ctx, "SELECT pg_advisory_lock($1, $2)", hi, lo)
    if err != nil {
        return fmt.Errorf("acquire project advisory lock: %w", err)
    }
    return nil
}

// releaseProjectLock 释放上面拿的锁。
//
// 必须用同一个 conn —— Postgres advisory lock 是 session-bound 的，
// 错连接 unlock 会静默失败（pg_advisory_unlock 返回 false 而不报错）。
func (w *Worker) releaseProjectLock(ctx context.Context, conn *sql.Conn, projectID uuid.UUID) error {
    hi, lo := projectAdvisoryLockKeys(projectID)
    var ok bool
    err := conn.QueryRowContext(ctx, "SELECT pg_advisory_unlock($1, $2)", hi, lo).Scan(&ok)
    if err != nil {
        return fmt.Errorf("release project advisory lock: %w", err)
    }
    if !ok {
        // 连接池错位的兜底：unlock 在不持有该锁的连接上调用返回 false
        return fmt.Errorf("pg_advisory_unlock returned false (wrong connection?)")
    }
    return nil
}
```

### 4.3 调用规范（含失败兜底）

```go
// AnalyzeWithFingerprint 是 P0.2 引入的新主流程，由 executeJob 调用。
func (w *Worker) AnalyzeWithFingerprint(ctx context.Context, job *models.Job) (rerr error) {
    // 1. pin 一个 Postgres 连接 —— advisory lock 必须 session-bound
    conn, err := w.sqlDB.Conn(ctx)
    if err != nil {
        return fmt.Errorf("pin postgres conn: %w", err)
    }
    // 关键：连接 close 必须在 unlock 之后。defer 是 LIFO，所以先 defer close、再 defer unlock。
    defer conn.Close()

    if err := w.acquireProjectLock(ctx, conn, job.ProjectID); err != nil {
        return err
    }
    // 立即启动 heartbeat 保持 pinned conn 活跃（详见 §4.6）
    hbCancel := w.startLockHeartbeat(ctx, conn, job.ProjectID)
    defer hbCancel()  // 在下面 defer releaseProjectLock 之前停 ticker（LIFO）
    // 失败兜底：无论 panic 还是 error 都要 unlock
    defer func() {
        if uerr := w.releaseProjectLock(context.Background(), conn, job.ProjectID); uerr != nil {
            w.logger.Error("failed to release project lock", "project_id", job.ProjectID, "err", uerr)
            if rerr == nil {
                rerr = uerr
            }
        }
    }()

    // ... 锁内业务：起 analysis_run + 跑分析 + LOAD-PATCH-SAVE ...
    return w.analyzeUnderLock(ctx, conn, job)
}
```

要点：

1. **必须 pin conn**：advisory lock 是连接绑定的，必须 `db.Conn(ctx)` 拿到固定连接
2. **defer LIFO**：先 `defer conn.Close()`、然后 `defer releaseProjectLock`、再 `defer hbCancel`
   —— heartbeat 取消跑在 release 前，release 跑在 close 前
3. **release 用 `context.Background()`**：上层 ctx 可能已经 cancel，但 unlock 不能因为 cancel 跳过
4. **release 失败 log + 兜底**：错连接 release 静默失败，要 log + 把 unlock 失败传播到 rerr
5. **heartbeat 必须用同一 conn**：心跳必须发到 acquire lock 的那个 pinned conn 上，否则保不住锁
   持有的连接（详见 §4.6）

### 4.4 锁粒度选择

- **粒度**：project_id 级（一个项目最多一个 Worker 在跑）
- **不细化到 file 级**：file 级锁需要 N 把锁，会有 acquire 顺序死锁问题；且 v1.1 没有 PARTIAL，没有 file 级并行写入需求
- **不粗化到 user 级**：同一用户多项目并行分析是正常场景，没理由互斥

### 4.5 锁等待行为

`pg_advisory_lock`（非 try 版本）会阻塞直到拿到。Worker 看到等待时应该 emit metric：

```go
acqStart := time.Now()
if err := w.acquireProjectLock(ctx, conn, job.ProjectID); err != nil {
    return err
}
waitDur := time.Since(acqStart).Seconds()
metrics.ProjectLockWaitDuration.WithLabelValues(w.language).Observe(waitDur)
```

如果等待 > 阈值（如 5 分钟），可以触发告警；不阻塞主流程。

### 4.6 防 TCP idle 静默断连（锁失效保护）

**问题**（agy r3 review C1+C2 blocker 3 暴露）：

session-level advisory lock 强依赖 pinned TCP 连接存活。云原生 / 公司内网常见的 idle TCP 断连行为
会使锁悄无声息失效：

- AWS NAT Gateway：350s idle 之后丢 socket
- 公司防火墙 / load balancer：典型 60s ~ 5min idle 后断
- Postgres backend 一旦感知到 socket 断开（read EOF），就终止该 backend session
- session 终止 → 该 session 持有的所有 advisory lock 自动释放
- 其它 worker `pg_advisory_lock` 立即拿到锁 → 数据竞态（同项目并发分析）

大仓全量分析（SSA 加载 + analyzer + Neo4j write）耗时 5 ~ 30 分钟，pinned conn 在这段时间内
**完全没有任何 SQL 流量**（advisory_lock 拿完到 analyzeUnderLock 内 LOAD 之间几乎全静默）。

**双层保护**：

#### 4.6.1 DSN 级 TCP keepalive（最低保护）

PostgreSQL DSN 参数（libpq 标准）：

```
keepalives=1&keepalives_idle=60&keepalives_interval=10&keepalives_count=3
```

含义：60 秒无流量启动 TCP keepalive；每 10 秒探测一次；3 次未应答则报死。

部署位置：
- `internal/config/postgres.go`（或等价 DSN builder）
- 兼容 Docker / 单机 / 云环境

#### 4.6.2 应用级 heartbeat goroutine（推荐叠加）

DSN keepalive 是 OS 层保护，**应用感知不到失败**——除非下一个 SQL 调用才会触发。
对 advisory_lock 这种"持锁但长时间无活动"的场景，**应用主动发心跳**才能感知失效并采取措施。

```go
// startLockHeartbeat 在 pinned conn 上每 60s 跑一次 SELECT 1，
// 主动维持 TCP socket 活跃；任何失败都立即 emit metric + 取消上层 ctx。
//
// 注意：心跳必须用 acquire 时的同一个 conn —— 否则不能保住 advisory_lock 的连接。
func (w *Worker) startLockHeartbeat(
    parent context.Context,
    conn *sql.Conn,
    projectID uuid.UUID,
) (cancel context.CancelFunc) {
    hbCtx, cancel := context.WithCancel(parent)
    go func() {
        ticker := time.NewTicker(60 * time.Second)
        defer ticker.Stop()
        for {
            select {
            case <-hbCtx.Done():
                return
            case <-ticker.C:
                if _, err := conn.ExecContext(hbCtx, "SELECT 1"); err != nil {
                    metrics.ProjectLockHeartbeatFailures.WithLabelValues(w.language).Inc()
                    w.logger.Error("advisory_lock heartbeat failed; lock may be lost",
                        "project_id", projectID, "err", err)
                    // 不在这里主动 cancel parent ctx；让主流程在下一次 SQL/Cypher 写入时
                    // 感知失败并通过 fail-fast 链路上报；避免在 heartbeat 路径处理 unwind。
                }
            }
        }
    }()
    return cancel
}
```

在 §4.3 `AnalyzeWithFingerprint` 调用规范中，acquire 成功后立即启动 heartbeat、
release 前停止：

```go
// 接 §4.3 acquireProjectLock 成功之后：
hbCancel := w.startLockHeartbeat(ctx, conn, job.ProjectID)
defer hbCancel()  // 在 defer releaseProjectLock 之前停 ticker
```

#### 4.6.3 监控点（与 0005 perf metrics catalog §4 对齐）

- `codescalpel_project_lock_heartbeat_failures_total` (Counter)
- `codescalpel_project_lock_held_duration_seconds` (Histogram) —— acquire 到 release 的耗时；
  长尾若超 idle drop 阈值（如 350s 在 AWS NAT 后），强烈提示要确认 heartbeat 工作中

---

## 5. LOAD-PATCH-SAVE 流程

### 5.1 为什么必须 LOAD-PATCH-SAVE 而非 OVERWRITE

UA 调研报告 §7.6 + issue #152 的根因——曾经的 incremental update **只写了重分析的那批文件的指纹**，覆盖了"未重分析"文件的旧 fingerprint，导致下次 auto-update 看不到基线全部判 STRUCTURAL，永久升级到 FULL_UPDATE。

CS 不能犯同样的错：UpdateFull 路径只能写本轮真实扫到的文件，**绝不能 DELETE 整个项目的 fingerprints 然后整批 INSERT**。

### 5.2 SAVE 阶段伪代码

```go
// saveFingerprintsLoadPatch 在 Postgres 单库事务内做 UPSERT。
//
// 关键纪律（避坑 UA #152 / #153）：
//   1. 空 set GUARD：existing > 0 但 newFps == 0 → 拒绝写入（防止 silent load failure 清空 store）
//   2. UPSERT 而不是 DELETE+INSERT：保留未重分析文件的旧 fingerprint
//   3. fingerprints 必须先于 completion 标记保存（DB 层 CHECK 约束 + 应用层顺序）
func (w *Worker) saveFingerprintsLoadPatch(
    ctx context.Context,
    tx *gorm.DB,
    run *models.AnalysisRun,        // 需要 run.StartedAt 做 DELETE 边界
    projectID uuid.UUID,
    existing map[string]*models.ProjectFileFingerprint,
    newFps map[string]*models.ProjectFileFingerprint,
) error {
    runID := run.ID
    // GUARD #1：空 set 检测（UA #152 根因）
    if len(existing) > 0 && len(newFps) == 0 {
        return fmt.Errorf(
            "refusing to save empty fingerprints over %d existing (project_id=%s, run_id=%s)",
            len(existing), projectID, runID,
        )
    }

    now := time.Now()

    // PATCH：UPSERT 本轮见到的文件
    //   - ON CONFLICT (project_id, file_path) DO UPDATE
    //   - 只更新 content_hash / language / last_analyzed_at / last_analyzed_run / last_seen_at
    //   - schema_version / created_at 保留
    for _, fp := range newFps {
        fp.ProjectID = projectID
        fp.LastAnalyzedRun = runID
        fp.LastAnalyzedAt = now
        fp.LastSeenAt = now
        // GORM Upsert
        if err := tx.Clauses(clause.OnConflict{
            Columns: []clause.Column{{Name: "project_id"}, {Name: "file_path"}},
            DoUpdates: clause.AssignmentColumns([]string{
                "language", "content_hash",
                "last_analyzed_at", "last_analyzed_run", "last_seen_at",
                "updated_at",
            }),
        }).Create(fp).Error; err != nil {
            return fmt.Errorf("upsert fingerprint %s: %w", fp.FilePath, err)
        }
    }

    // DELETE：本轮未触达的 file_path（视为文件已删除）
    //
    // 为什么用 last_seen_at < run.StartedAt 而非 NOT IN (newPaths)：
    //   - Postgres 协议参数槽位上限 65535（16-bit unsigned）；大仓 newPaths 超限 → 协议错误
    //   - last_seen_at 在 PATCH 阶段已经 bump 到 now（>= run.StartedAt），未 PATCH 的文件
    //     last_seen_at 仍是上一 run 的时间戳（< run.StartedAt），单参数完成清理，免疫规模
    //   - 索引 (project_id, last_seen_at) 上 range scan 复杂度 O(log n + k)，k = 待删数
    if err := tx.Where(
        "project_id = ? AND last_seen_at < ?",
        projectID, run.StartedAt,
    ).Delete(&models.ProjectFileFingerprint{}).Error; err != nil {
        return fmt.Errorf("delete stale fingerprints: %w", err)
    }

    return nil
}
```

### 5.3 主流程伪代码

```go
func (w *Worker) analyzeUnderLock(ctx context.Context, conn *sql.Conn, job *models.Job) error {
    // 1. 起 analysis_run（pending / pending）
    run := &models.AnalysisRun{
        ID:                uuid.New(),
        ProjectID:         job.ProjectID,
        JobID:             job.ID,
        SourceVersion:     job.CommitHash,
        UpdateDecision:    models.UpdateDecisionPending,
        GraphWriteStatus:  models.GraphWriteStatusPending,
        StartedAt:         time.Now(),
    }
    if err := w.db.Create(run).Error; err != nil {
        return fmt.Errorf("create analysis_run: %w", err)
    }

    // 2. 下载源码 + 解压（沿用现有 downloadSource）
    sourceDir, cleanup, err := w.downloadSource(ctx, job)
    if err != nil {
        return w.finalizeRunFailed(run, err)
    }
    defer cleanup()

    // 3. LOAD existing fingerprints
    var existingList []models.ProjectFileFingerprint
    if err := w.db.Where("project_id = ?", job.ProjectID).Find(&existingList).Error; err != nil {
        return w.finalizeRunFailed(run, fmt.Errorf("load existing fingerprints: %w", err))
    }
    existing := indexByPath(existingList)

    // 4. 计算 newFps（SHA-256 of raw bytes）
    newFps, err := w.computeFileFingerprints(ctx, sourceDir, job.Language)
    if err != nil {
        return w.finalizeRunFailed(run, fmt.Errorf("compute fingerprints: %w", err))
    }

    // 5. ClassifyFiles + DecideUpdate
    changes := make(map[string]ChangeLevel)
    for path, fp := range newFps {
        changes[path] = ClassifyFile(fp, existing[path])
    }
    deletions := DetectDeletions(existing, newFps)
    decision := UpdateDecisionFor(changes, deletions)

    // 特判：首次分析（existing 为空）—— 没有"未变化"概念，强制 Full 建基线
    if len(existing) == 0 {
        decision = models.UpdateDecisionFull
    }

    run.UpdateDecision = decision
    w.db.Model(run).Update("update_decision", decision)

    switch decision {
    case models.UpdateDecisionSkip:
        // 6a. SKIP 路径：仅 bump last_seen_at
        if err := w.bumpLastSeen(ctx, job.ProjectID, newFps); err != nil {
            return w.finalizeRunFailed(run, err)
        }
        return w.finalizeRunCompleted(run)

    case models.UpdateDecisionFull:
        // 6b. FULL 路径：跑现有全量 pipeline
        run.GraphWriteStatus = models.GraphWriteStatusInProgress
        w.db.Model(run).Update("graph_write_status", models.GraphWriteStatusInProgress)

        if err := w.runFullPipeline(ctx, job, sourceDir); err != nil {
            return w.finalizeRunFailed(run, err)
        }

        // 7. LOAD-PATCH-SAVE fingerprints（单库 transaction）
        if err := w.db.Transaction(func(tx *gorm.DB) error {
            return w.saveFingerprintsLoadPatch(ctx, tx, run.ID, job.ProjectID, existing, newFps)
        }); err != nil {
            return w.finalizeRunFailed(run, err)
        }

        // 8. 标记 fingerprints_saved_at —— 必须在 completion 之前
        now := time.Now()
        run.FingerprintsSavedAt = &now
        w.db.Model(run).Update("fingerprints_saved_at", now)

        return w.finalizeRunCompleted(run)
    }

    return fmt.Errorf("unexpected decision: %s", decision)
}

func (w *Worker) finalizeRunCompleted(run *models.AnalysisRun) error {
    now := time.Now()
    run.CompletedAt = &now
    run.GraphWriteStatus = models.GraphWriteStatusCompleted
    if err := w.db.Model(run).Updates(map[string]any{
        "completed_at":       now,
        "graph_write_status": models.GraphWriteStatusCompleted,
    }).Error; err != nil {
        return err
    }
    // CAS 更新 projects.latest_successful_run_id（详见 §6）
    return w.casUpdateLatestSuccessful(run.ProjectID, run.ID, now)
}

func (w *Worker) finalizeRunFailed(run *models.AnalysisRun, runErr error) error {
    now := time.Now()
    w.db.Model(run).Updates(map[string]any{
        "completed_at":       now,
        "graph_write_status": models.GraphWriteStatusFailed,
        "error_message":      runErr.Error(),
    })
    return runErr
}
```

### 5.4 顺序约束图

```
[起 run pending]
        |
        v
[下载源码 + 解压]
        |
        v
[LOAD existing]
        |
        v
[计算 newFps]
        |
        v
[ClassifyFile + DecideUpdate]
        |
   +----+----+
   |         |
   v         v
[SKIP]    [FULL]
   |         |
   |         v
   |    [run analyzer]
   |         |
   |         v
   |    [WriteIRIncremental → Neo4j]
   |         |
   |         v
   |    [LOAD-PATCH-SAVE fingerprints (TX)]
   |         |
   |         v
   |    [set fingerprints_saved_at]
   |         |
   +----+----+
        |
        v
[bumpLastSeen (SKIP only)]
        |
        v
[set completed_at + status=completed]   ← 必须在 fingerprints_saved_at 之后
        |
        v
[CAS update projects.latest_successful_*]
```

### 5.5 不跨库 transaction 纪律

- **Postgres 内**：fingerprints 表 + analysis_runs 表的写入在同一 GORM transaction 里
- **Postgres ↔ Neo4j**：**绝不开跨库 transaction**。Neo4j 写入失败时，analysis_runs.graph_write_status 标 `failed`，下一轮重试时**当成新 run**，不复用旧 fingerprint 基线
- **重试纪律**：失败 run 的 fingerprints 不能落盘（顺序保证），所以下次重试时 LOAD 出来的 existing 还是旧基线，**不会出现"半个基线"问题**

---

## 6. CAS 防覆盖

### 6.1 问题场景

```
T0: Run A 启动（project P）
T1: Run B 启动（project P）—— 等待 advisory lock
T2: Run A 跑 FULL 失败、释放锁
T3: Run B 拿到锁，跑 SKIP（基于 Run A 之前的基线）
T4: Run B 完成，写 projects.latest_successful = Run B, completed_at = T4
T5: Run A 重试（manual / queue retry），又是 project P
T6: Run A 跑 FULL 成功，completed_at = T6 > T4
T7: 但如果 Run A 是基于 T0 的源代码，T6 < 现在的实际版本...
```

实际生产更常见的并发：

```
T0: Worker 1 拿到 Job J1（project P）
T1: Worker 2 拿到 Job J2（project P，更新的源代码）
T2: Worker 2 拿锁、跑完、完成 completed_at = T2
T3: Worker 1 因为重试 + 慢节点 + 延后完成 completed_at = T3 > T2
T4: 但 J2 用的是更新的 commit！
```

为了避免"老 run 覆盖新 run"，写 `latest_successful_run_id` 必须用 CAS。

### 6.2 CAS SQL（详见 §2.4）

```sql
UPDATE projects
SET    latest_successful_run_id       = $new_run_id,
       latest_successful_completed_at = $new_completed_at,
       updated_at                     = NOW()
WHERE  id = $project_id
  AND  (
       latest_successful_completed_at IS NULL
       OR latest_successful_completed_at < $new_completed_at
  );
```

### 6.3 Go 实现

```go
func (w *Worker) casUpdateLatestSuccessful(
    projectID uuid.UUID,
    runID uuid.UUID,
    completedAt time.Time,
) error {
    res := w.db.Exec(`
        UPDATE projects
        SET latest_successful_run_id = ?,
            latest_successful_completed_at = ?,
            updated_at = NOW()
        WHERE id = ?
          AND (latest_successful_completed_at IS NULL
               OR latest_successful_completed_at < ?)
    `, runID, completedAt, projectID, completedAt)
    if res.Error != nil {
        return fmt.Errorf("CAS update latest_successful: %w", res.Error)
    }
    if res.RowsAffected == 0 {
        w.logger.Info(
            "CAS skipped: a newer successful run already recorded",
            "project_id", projectID, "this_run", runID, "this_completed_at", completedAt,
        )
        metrics.CASSkipTotal.WithLabelValues(w.language).Inc()
    }
    return nil
}
```

`RowsAffected == 0` 是预期行为（不是错误）：表示在本 run 完成之前已经有更新的 run 完成了 CAS。

### 6.4 与 `analysis_runs.completed_at` 的关系

- `analysis_runs.completed_at`：**每个 run 都有自己的**，标记本 run 何时完成
- `projects.latest_successful_completed_at`：**项目级最新成功 run 的 completed_at**，CAS 单调递增

读取"项目当前 graph 是哪一 run 写的"：

```sql
SELECT p.latest_successful_run_id, p.latest_successful_completed_at,
       ar.update_decision, ar.source_version
FROM   projects p
LEFT JOIN analysis_runs ar ON ar.id = p.latest_successful_run_id
WHERE  p.id = $project_id;
```

---

## 7. 单测场景设计

### 7.1 单测层（pure Go，mock DB）

| # | 场景 | 输入 | 期望 |
|---|---|---|---|
| 1 | `ClassifyFile` — 文件不变 | newFp.content_hash == existing.content_hash | NONE |
| 2 | `ClassifyFile` — 文件 hash 变 | hash 不同 | CHANGED |
| 3 | `ClassifyFile` — 新文件 | existing == nil | CHANGED |
| 4 | `DecideUpdate` — 全 NONE | map 里全部 NONE | Skip |
| 5 | `DecideUpdate` — 有任一 CHANGED | 混合 | Full |
| 6 | `DetectDeletions` — 有文件被删 | existing 多于 newFps | 返回 deleted 列表 |
| 7 | `UpdateDecisionFor` — 有 deletion | deletions 非空 | Full |
| 8 | `projectAdvisoryLockKeys` — 唯一性 | 1000 个 random UUID | (hi, lo) 全不冲突 |

### 7.2 Repository 层测试（含真 Postgres）

| # | 场景 | 设置 | 验证 |
|---|---|---|---|
| 9 | **首次分析建基线** | fingerprint 表空，新 run 跑 FULL | 落盘 N 个 fingerprint；run.update_decision='full'；fingerprints_saved_at < completed_at |
| 10 | **二次零变化 → Skip** | 第一轮 FULL 完，第二轮喂同样 hashes | run.update_decision='skip'；Neo4j 0 次写入；Worker < 5 秒（在前提下） |
| 11 | **改一个文件 → Full** | 改一个文件 hash | run.update_decision='full'；fingerprint 表对应行 last_analyzed_run 更新 |
| 12 | **LOAD-PATCH-SAVE GUARD：空 set 拒绝覆盖** | existing 有 100 行，传 newFps={} | 函数返回 error，DB 行数不变 |
| 13 | **LOAD-PATCH-SAVE 保留未重分析文件** | 第一轮 100 文件，第二轮 modify 10 文件 | DB 仍有 100 行，10 行 hash 更新、90 行不变 |
| 14 | **fingerprints_saved_at 必须 < completed_at**（DB CHECK）| 故意先 SET completed_at 再 SET fingerprints_saved_at（更新值更大）| Postgres CHECK 约束拒绝、抛错 |
| 15 | **DB 层 update_decision CHECK** | 试写 `update_decision='partial'` | CHECK 约束拒绝 |

### 7.3 并发集成测试

| # | 场景 | 设置 | 验证 |
|---|---|---|---|
| 16 | **项目锁：两 Worker 同时分析同项目 → 一个等** | spawn 两个 goroutine 同 project_id | 一个在 pg_advisory_lock 等待，另一个完成后才进入 |
| 17 | **项目锁：不同项目不互斥** | spawn 两个 goroutine 不同 project_id | 两个并发执行无等待 |
| 18 | **panic 时 unlock 兜底** | 业务函数 panic | defer 路径释放 lock；后续 Worker 能拿到 |
| 19 | **错连接 release 报错** | 故意用别的 conn release | pg_advisory_unlock 返回 false，记录错误 |
| 20 | **CAS：旧 run 后完成不覆盖新 run** | Run A completed_at=T1，Run B completed_at=T2 > T1，先 CAS B 再 CAS A | projects.latest_successful_run_id = B 不变；A 的 CAS RowsAffected=0 |
| 21 | **CAS：新 run 后完成覆盖旧 run** | 顺序反过来 | latest_successful_run_id 最终为新 run |

### 7.4 Smoke 端到端（依赖 gin demo project）

| # | 场景 | 验证 |
|---|---|---|
| 22 | gin 首次分析 + 二次零变化 | 第一次 FULL，第二次 SKIP；第二次 Worker 端到端（不含 S3 download）< 5 秒 |
| 23 | gin 改一个文件后 analyze | 决策 Full；fingerprint 表对应行更新；Neo4j 节点数稳定 |
| 24 | schema_version mismatch 走 FULL | 手动改 fingerprint 表里某行 schema_version=0 | 下次 analyze 走 FULL |

### 7.5 不在 v1.1 单测范围

- 重命名识别（v1.2 PARTIAL）
- public_api_hash 算法准确性（v1.2 PARTIAL）
- COSMETIC 档（不引入）
- Neo4j 跨实例故障注入（基础设施测试，不在 P0.2 范围）

---

## 8. 兼容性与迁移

### 8.1 老项目首次跑

- 启动时 `project_file_fingerprints` 表为空 → 任一 run 都走 UpdateFull 建基线
- 第一次 FULL 完后，**第二次分析才能走 SKIP**

### 8.2 schema_version 演进

- 当前 `schema_version = 1`，对应 v1.1 P0.2 的纯 content_hash 模式
- v1.2 加 public_api_hash 时，schema_version → 2，**老 fingerprint 不复用**（启动期检查、强制走 FULL）
- 检查逻辑（伪代码）：

```go
const CurrentSchemaVersion = 1

func (w *Worker) checkFingerprintSchema(projectID uuid.UUID) (bool, error) {
    var oldVersionCount int64
    err := w.db.Model(&models.ProjectFileFingerprint{}).
        Where("project_id = ? AND schema_version != ?", projectID, CurrentSchemaVersion).
        Count(&oldVersionCount).Error
    if err != nil {
        return false, err
    }
    return oldVersionCount > 0, nil  // 有旧版本 → 走 FULL
}
```

### 8.3 与现有 `GenerationRun.SourceFingerprint` 的关系

- `GenerationRun.SourceFingerprint`（codeset 级单 hash）**不被本 ADR 修改、不被本 ADR 消费**
- 它是 generation 侧的产物，与 analysis 侧的 file-level fingerprint 是两个独立用途
- v1.1 P0.2 不动 generation_runs 表

### 8.4 现有 `WriteIRIncremental` 兼容

- UpdateFull 路径直接复用现有 `executeJob` 主流程
- 不修改 Neo4j writer 任何行为
- 加入位置：**在 `executeJob` 入口处插入决策**，FULL 时调用原流程，SKIP 时短路返回

---

## 9. 验收标准

### 9.1 功能验收（必过）

- [V1] `project_file_fingerprints` + `analysis_runs` 表 migration 跑通；rollback 跑通
- [V2] `projects` 表 ALTER 加列 + index 跑通
- [V3] §7 列表里的 24 个单测场景全部通过
- [V4] 同项目二次 analyze（零文件变化）→ UpdateSkip，**前提**：文件已枚举、源码已在本地，Worker 端到端 < 5 秒
- [V5] 改一个文件 → UpdateFull，跑全量
- [V6] 项目锁：两 Worker 同时同项目 → 一个等
- [V7] CAS：旧 run 完成时不覆盖新 run 的 latest_successful
- [V8] LOAD-PATCH-SAVE GUARD：空 set 拒绝覆盖

### 9.2 性能 baseline（参考）

- gin demo 项目（< 200 文件）：
  - 首次 FULL：基线时间（取实际跑出来的值）
  - 二次 SKIP：< 5 秒（前提同 V4）
  - 改 1 文件 FULL：与首次接近（v1.1 不省 analyzer 主耗时）

- 平均 Worker 耗时下降 **30-50%**（修正自原 60-80%，依赖项目里 SKIP 路径占比）

### 9.3 非验收项（明确不卡）

- v1.2 PARTIAL_UPDATE 收益 —— 不在 P0.2 范围
- LLM benchmark A/B —— 不在 P0.2 范围（按 §1.8 设计原则，"fingerprint 这类基础设施改动不被 LLM benchmark gate 卡死，单测 + 端到端测试就够"）

---

## 10. 风险与降级

| 风险 | 概率 | 影响 | 降级 / 监控 |
|---|---|---|---|
| advisory lock 错连接 release 静默失败 | 中 | Worker 异常退出残留死锁 | release 函数检查返回值并 log + metric；运维定期扫 pg_locks 清理 |
| 大仓 fingerprint 计算本身慢（百万文件 SHA-256）| 低 | SKIP 路径不到 5 秒 | 并发 hash 计算（goroutine pool）；不在范围内 |
| GORM transaction 长事务占连接 | 低 | LOAD-PATCH-SAVE TX 内若分析慢会扛连接 | 设计上 TX 只包 SAVE 阶段，不包 analyze；analyze 在 TX 外 |
| schema_version 升级时旧基线失效 | 高 | 全项目一次性走 FULL | 文档化升级流程；提前公告；不在线无缝（接受短期成本）|
| `pg_advisory_lock` 长等待 | 中 | Worker 队列堆积 | 监控 ProjectLockWaitDuration；阈值告警 |
| Postgres ↔ Neo4j 半失败 | 低 | analysis_runs 标 failed，重试时基线 unchanged | 重试机制依赖 jobs 表现有 attempts 机制 |
| Worker 取错 project（lock 拿到、但 source 走错）| 低 | 写错 fingerprint | 在 lock 之后再读取 job + project 一致性 |
| 文件被频繁 chmod / touch 但 content 未变 | 低 | content_hash 不变 → 正确 SKIP（这是预期）| 不是 bug |

---

## 11. 与其它 P0/P1 的依赖

| 项 | 依赖关系 |
|---|---|
| P0.1（proto 词表）| **前置**：FULL 路径需要新词表 validation；P0.2 不直接消费 proto enum，但 FULL 路径写 Neo4j 时会走 P0.1 验证 |
| P0.3（graph-first prompt）| 无依赖 |
| P0.4（benchmark harness）| **无依赖**：P0.2 验收不走 LLM benchmark（§1.8 设计原则）|
| P1.3（PARTIAL_UPDATE）| **依赖 P0.2 数据模型**：PARTIAL 路径需要本 ADR 的 fingerprint + analysis_runs + 项目锁，P1.3 不需要再造一遍 |
| P1.4（synthesized edges provenance）| 无依赖 |

---

## 12. 实施计划

| Step | 内容 | 估时 |
|---|---|---|
| 1 | 三张表 + ALTER projects migration + rollback | 1 天 |
| 2 | GORM models 落地 + 单测 schema | 1 天 |
| 3 | `ClassifyFile` + `DecideUpdate` + `DetectDeletions` 纯函数 + 单测 | 1 天 |
| 4 | `projectAdvisoryLockKeys` + acquire/release + 单测 | 1 天 |
| 5 | `computeFileFingerprints`（SHA-256 + 并发 worker） | 1 天 |
| 6 | `saveFingerprintsLoadPatch` + GUARD 单测 | 1.5 天 |
| 7 | `casUpdateLatestSuccessful` + CAS 集成测试 | 1 天 |
| 8 | Worker 主流程接入（`AnalyzeWithFingerprint` 包住 `executeJob`） | 2 天 |
| 9 | 并发集成测试（场景 16-21） | 1.5 天 |
| 10 | Smoke 端到端（场景 22-24） | 1.5 天 |
| 11 | Metrics + Logs + Docs | 1 天 |
| 12 | 老项目兼容性验证 | 0.5 天 |
| **合计** | | **13 天 ≈ 2.5 周** |

匹配 v1.1 RD 指导书估算（"2-3 周"）。

---

## 13. v1.2 推延项明细

本 ADR 范围之外、推延到 v1.2 的事项：

1. **PARTIAL_UPDATE 路径**：需要 file-scoped patch writer。当前 `Client.WriteIRIncremental` 会"删全项目 active 边 + mark 未触达 nodes 为 Deleted"，PARTIAL 路径必须先有：
   - file-scoped edge deletion（按 source.file_path / target.file_path 过滤）
   - 不能复用 phase 3 deletion 探测（会误删未改文件的 nodes）

2. **三段 hash**：`public_api_hash` + `dependency_graph_hash`，配合 COSMETIC 档支持 PARTIAL_UPDATE 的细粒度决策

3. **重命名识别**：基于 content fuzzy match 的 file rename detection

4. **affected API**：把变化文件传播到外部 CI（v1.2+）

5. **跨 schema_version 自动迁移**：当前是"全项目走 FULL 重建"，v1.2 可以做"增量补 hash"

---

## 14. 决策回顾

吸收的 Codex 反馈映射表：

| Codex 反馈 | 严重度 | 本 ADR 处置 | 位置 |
|---|---|---|---|
| `codeset_id BIGINT` 类型错 | A | 全表用 `project_id UUID REFERENCES projects(id)` | §2.2 / §2.3 |
| `structure_hash` 太粗 | A | v1.1 只算 content_hash，public/dependency 推 P1.3 | §1.2 / §2.2 |
| `public/dependency hash` 算了不用浪费（A6）| A | v1.1 不算不存；P1.3 ALTER TABLE 时再加 | §1.2 / §2.2 |
| PARTIAL_UPDATE 会删未改文件图 | A | v1.1 只做 unchanged-skip，PARTIAL 推 P1.3 | §1.2 / §13 |
| 跨库 transaction 不可行（A8）| A | `analysis_runs` 状态机 + 不开跨库 TX | §2.3 / §5.5 |
| advisory `xact_lock` 长事务占连接池（B2 blocker）| 🔴 | session-level `pg_advisory_lock` + 双 key + defer unlock | §4 |
| `analysis_runs` 缺 `job_id` 关联（B3 blocker）| 🔴 | 加 `job_id UUID REFERENCES jobs(id)` + `UNIQUE(job_id)` | §2.3 |
| 旧 run 覆盖新 run latest_successful（A8 续）| A | `projects` 加 `latest_successful_*` 列 + CAS update | §2.4 / §6 |
| LOAD-PATCH-SAVE 空 set 必须 GUARD（UA #152） | A | §5.2 GUARD 实现 + 单测场景 12 | §5.2 / §7.2 |
| fingerprints 必须先于 completion（UA #153）| A | DB CHECK 约束 + 应用层顺序 | §2.3 / §5.4 |
| Codex r2 C2：< 5 秒缺前提 | C | §1.4 / §9.1 V4 加"文件已枚举、源码已在本地"前提 | §1.4 / §9.1 |
| Codex r2 C5（与 P0.2 无关）| — | — | — |

---

## 15. 状态机汇总图

`analysis_runs` 状态机（`update_decision` + `graph_write_status` 双轴）：

```
update_decision:
  pending → skip
  pending → full

graph_write_status:
  pending → in_progress（仅 full 路径）
  in_progress → completed
  in_progress → failed
  pending → completed（仅 skip 路径，直接跳过 in_progress）
  pending → failed（任何阶段失败）

合法终态：
  (skip, completed)        — 零变化跳过
  (full, completed)        — 全量分析完成
  (skip, failed)           — 决策为 skip 但 bumpLastSeen 失败（少见）
  (full, failed)           — analyzer 或 Neo4j 写入失败
  (pending, failed)        — 决策前就失败（如 LOAD existing 报错）
```

---

> **本 ADR 状态**：Proposed。等 v1.1 P0.2 kickoff 后进入 Accepted。
> **下一步**：按 §12 实施计划起 `agentic/tasks/<task-id>-v1.1-p0.2/` 走完整 5 份文档流程。

---

## Changelog

| 版本 | 日期 | 摘要 | 来源 |
|---|---|---|---|
| 0.2.0 | 2026-05-25 | §5.2 失效指纹 DELETE 从 `file_path NOT IN (?)` 改为 `last_seen_at < run.StartedAt`：免疫大仓 Postgres 65535 参数槽位上限；`saveFingerprintsLoadPatch` 函数签名 `runID uuid.UUID` 改为 `run *models.AnalysisRun`（同时取 ID 与 StartedAt）；migration SQL 加复合索引 `idx_fingerprints_project_last_seen` 支持 range scan | agy r3 review C1+C2 blocker 2 (B-ADR-2) |
| 0.2.0 | 2026-05-25 | §4 新增 §4.6 防 TCP idle 静默断连保护：DSN 加 keepalives 参数 + 应用级 heartbeat goroutine 60s `SELECT 1` 维持 pinned conn；§4.3 调用规范加入 heartbeat 启停；新增 metric `codescalpel_project_lock_heartbeat_failures_total` + `codescalpel_project_lock_held_duration_seconds` | agy r3 review C1+C2 blocker 3 (B-ADR-3) |
| 0.1.0 | 2026-05-25 | 初版（task 202605251153-v1.1-p0-foundation 设计阶段）| — |
