# 03 方案设计 — embedding dim 可配置（P 级附加）

## 文档信息

- Task ID: `202605172247-embedding-dim-configurable`
- 任务分级: P 级（数据库结构变更）
- 上游文档: `01-requirements.md` / `02-current-state.md`
- 创建日期: 2026-05-17

---

## 候选方案对比

### 方案 A — 启动期 ensureVectorDim 兜底（**采用**）

**做法**：

1. `internal/models/diagram_set.go` 把 `Vector pgvector.Vector \`gorm:"type:vector(1536)"\`` 去掉具体维度，写成 `gorm:"type:vector"` 占位。GORM 首次建表会生成 `vector` 列（pgvector 允许无维度声明 — 默认无约束）。
2. `cmd/server/main.go` 在 AutoMigrate 之后、`EnsureSystemDiagrams` 之前，跑一段 `ensureVectorDim(db, cfg.Embedding.Dimensions)`：
   - 查 `information_schema.columns` / `pg_attribute` 拿当前列的 `atttypmod`（pgvector 的 dim 编码在 typmod）
   - 跟 `cfg.Dimensions` 对比
   - 不一致时再分两路：
     - 表 0 行 → 直接 `ALTER TABLE ... TYPE vector(N)` 兜底
     - 表 ≥ 1 行 → fatal，提示 operator 显式处理（不偷偷动数据）
3. `internal/config/config.go` `EmbeddingConfig` 增 `Validate()`：dim ∈ [1, 16000]；越界 fatal。

**优点**：

- 改动面小（1 个 model tag + 1 个 main.go 函数 + 1 个 config 校验）
- 不引入新依赖
- 兼容旧数据库（已有 `vector(1536)` 表，启动会自动校准）
- ALTER 失败不静默，第二启动会再试一次

**缺点**：

- pgvector cast 跨维度有 case 不支持（见 Q4），对此本任务策略是「非空表 + dim 变化 = fatal，请人介入」
- 启动期间 fatal 会导致 server 起不来；trade-off 选择 fail-fast，避免 data corruption

### 方案 B — 删除 GORM AutoMigrate，全部走 SQL migration 文件

**做法**：引入 golang-migrate 或类似工具，把 `diagram_embeddings` 创建放到 `migrations/0001_diagram_embeddings.up.sql`，dim 从 env 读后渲染。

**优点**：

- 标准工业做法
- 迁移历史可追

**缺点**：

- 项目至今全部 GORM AutoMigrate，引入 migration 工具是架构级变更，超出本任务范围
- 跟 02-design.md 上游 Draw V3 设计的「不引入新依赖」原则冲突

**结论**：不采用，留作未来全仓库迁移工具化的更大 task。

### 方案 C — 让 indexer 拒绝写入并 emit metric

**做法**：embedder 写入前校验 vector len 与列宽是否一致，不一致直接拒绝、上报指标，让 operator 手动调整。

**优点**：

- 不动 schema、不动 main.go

**缺点**：

- 治标不治本，dim 错配仍然让 V6 不可用
- 把问题留给运行时，违反 G1 / G2 目标
- 拒绝 → 失败 → 重试循环，污染 job 表

**结论**：不采用，仅作为方案 A 的兜底补强（如果方案 A 兜底没能跑，至少 indexer 报错日志要包含 dim 不一致的明确提示）。

---

## 最终方案（方案 A 细化）

### 改动点 1：model GORM tag 去维度

`internal/models/diagram_set.go:78`

```diff
- Vector    pgvector.Vector      `gorm:"type:vector(1536)" json:"-"`
+ Vector    pgvector.Vector      `gorm:"type:vector"      json:"-"`
```

pgvector 允许无维度 vector 列（实际 typmod = -1），但实际上 pgvector 在 v0.6 起强烈建议带维度（便于 ivfflat / hnsw 索引）。本方案靠后续 ALTER 把维度调到位，所以 model tag 用「占位」语义即可。

### 改动点 2：main.go 加 ensureVectorDim

锚点：`cmd/server/main.go:110`（紧跟 `slog.Info("Database migration completed")` 之后）

新增一段：

```go
// Align diagram_embeddings.vector column width with EMBEDDING_DIMENSIONS.
// Empty table → safe to ALTER; non-empty table with dim mismatch → fatal
// (operator must drop/dump before changing dim; we don't silently cast).
if err := ensureVectorDim(db, "diagram_embeddings", "vector", cfg.Embedding.Dimensions); err != nil {
    slog.Error("Vector column dim alignment failed", "error", err)
    os.Exit(1)
}
```

并在 main.go 同文件加 helper 函数：

```go
func ensureVectorDim(db *gorm.DB, table, column string, want int) error {
    // pgvector stores dim in atttypmod (typmod = dim, or -1 for unbounded)
    var cur int
    err := db.Raw(`
        SELECT atttypmod FROM pg_attribute
        WHERE attrelid = ?::regclass AND attname = ? AND NOT attisdropped
    `, table, column).Scan(&cur).Error
    if err != nil {
        return fmt.Errorf("read column typmod: %w", err)
    }
    if cur == want {
        slog.Info("Vector column dim already aligned", "table", table, "column", column, "dim", want)
        return nil
    }
    var rows int64
    if err := db.Table(table).Count(&rows).Error; err != nil {
        return fmt.Errorf("count rows in %s: %w", table, err)
    }
    if rows > 0 {
        return fmt.Errorf(
            "vector dim mismatch in %s.%s (current=%d, want=%d) but table has %d rows; "+
            "refusing to ALTER to avoid data loss — drop or dump the table manually, then restart",
            table, column, cur, want, rows,
        )
    }
    sql := fmt.Sprintf("ALTER TABLE %s ALTER COLUMN %s TYPE vector(%d)", table, column, want)
    if err := db.Exec(sql).Error; err != nil {
        return fmt.Errorf("alter %s.%s to vector(%d): %w", table, column, want, err)
    }
    slog.Info("Vector column dim aligned", "table", table, "column", column, "from", cur, "to", want)
    return nil
}
```

注意点：

- pgvector 的 `atttypmod` 在无维度声明时是 `-1`，在 `vector(N)` 声明时**等于 N**（不是 N+4 或其他 offset，pgvector 简单存原值）。所以直接 `cur == want` 比较。
- `?::regclass` 让 GORM 把 string 转成 OID（避免 schema 前缀问题）
- ALTER 不带 `USING` 子句，pgvector 在空表上能成功；非空场景已经被前面的 rows > 0 fatal 拦下。

### 改动点 3：EmbeddingConfig.Validate

`internal/config/config.go:49-56`

```go
type EmbeddingConfig struct { ... }

// Validate ensures dim is a sane pgvector column width.
// pgvector hard limit: 16000 dimensions per column (v0.6+).
func (c EmbeddingConfig) Validate() error {
    if c.Dimensions < 1 || c.Dimensions > 16000 {
        return fmt.Errorf("EMBEDDING_DIMENSIONS must be in [1, 16000], got %d", c.Dimensions)
    }
    return nil
}
```

调用点：在 `LoadConfig()` 末尾、return 之前调一次：

```go
if err := cfg.Embedding.Validate(); err != nil {
    return nil, fmt.Errorf("invalid embedding config: %w", err)
}
```

server 启动时 `LoadConfig()` 失败已经走 `os.Exit(1)` 路径，所以不用额外加 fatal。

### 改动点 4：文档

`.env.example` 在 `EMBEDDING_*` 段加注释：

```
# EMBEDDING_DIMENSIONS — 向量列宽。换 provider 时必须改这个：
#   OpenAI text-embedding-3-small  → 1536（默认）
#   SiliconFlow BAAI/bge-m3        → 1024
#   智谱 embedding-3                → 2048
# 改这个值后重启 server，启动期会自动 ALTER diagram_embeddings.vector 列宽。
# 表非空时变更需要先 dump/drop 表，否则启动会 fatal。
EMBEDDING_DIMENSIONS=1536
```

`docs/draw-user-guide.md` 在「Embedding 配置」段加同样三个 provider 的对照表。

### 改动点 5：smoke compose 不变

`deployments/docker-compose.drawv3-smoke.yml:87` 已有 `EMBEDDING_DIMENSIONS=1536`。本任务 V5 验证时通过 shell `EMBEDDING_DIMENSIONS=1024` 覆盖（compose `${VAR:-1536}` 替换机制天然支持）。

---

## 接口/数据结构/配置变更

| 项 | 变更 |
|---|---|
| `diagram_embeddings.vector` 列类型 | `vector(1536)` → `vector(N)` 其中 N=cfg.Embedding.Dimensions |
| `EmbeddingConfig.Dimensions` 默认值 | 保持 1536（向后兼容） |
| `EmbeddingConfig` 新增方法 | `Validate() error` |
| `cmd/server/main.go` 新增函数 | `ensureVectorDim(db, table, column, want) error` |
| 启动新增日志 | `slog.Info("Vector column dim aligned/already aligned")` 或 fatal |

无任何 HTTP API 字段变更、无 frontend 改动。

## 兼容性影响

- **旧 schema 兼容**：已有的 `vector(1536)` 表启动后会被检测+ALTER 到 cfg.Dimensions（若空表）或 fatal（若非空 & dim 不同）。fatal 是预期行为，不算 regression——operator 看到日志就知道要 dump 数据。
- **旧 .env 兼容**：`EMBEDDING_DIMENSIONS` 没设时取默认 1536，跟之前完全一样。
- **API 契约不变**：所有 /api/v1/diagrams* 路由 payload 不变。

## 回滚方案

1. **代码层**：本任务单个 commit 用 `git revert <hash>` 即可回到旧实现（vector(1536) 硬编码）。
2. **schema 层**：若已 ALTER 到非 1536 维度，回滚 commit + 重启会触发新一轮检测：
   - 若表空，会再次 ALTER 回 1536（无数据损失）
   - 若表非空且 dim 已经是 1024，重启会 fatal，operator 需要先 `TRUNCATE diagram_embeddings` 再启动
3. **运维快速回滚 SQL**（应急）：
   ```sql
   ALTER TABLE diagram_embeddings ALTER COLUMN vector TYPE vector(1536);
   ```
   仅在表为空时安全。

## 验证方案

### 单元/编译

- `go build ./...` 通过
- `go vet ./...` 通过
- 现有 12 单测继续 pass

### 启动期自检

- `ensureVectorDim` 在 unit test 中难以 mock 整个 pg；通过 docker 集成验证更直接
- main.go 启动日志包含 `Vector column dim ... aligned` 一行

### 集成验证（带凭证 V6 真向量）

- 设置 `EMBEDDING_MODEL=BAAI/bge-m3` / `EMBEDDING_DIMENSIONS=1024`
- 重启 drawv3-smoke server
- 启动日志看到 `Vector column dim aligned, from=1536, to=1024`
- `psql \d diagram_embeddings` 列 `vector` 类型显示 `vector(1024)`
- reset 6 jobs → status='pending'
- 等 30s
- 6 jobs 全 status='success'
- `SELECT COUNT(*) FROM diagram_embeddings` 返回 12（content + style 各 6）
- `POST /api/v1/diagrams/search { intent:'similar', style_ref_id: <id> }` 返回非空 matches

### 配置错误路径

- 设 `EMBEDDING_DIMENSIONS=0` → server 启动 fatal，日志含 `EMBEDDING_DIMENSIONS must be in [1, 16000], got 0`
- 设 `EMBEDDING_DIMENSIONS=20000` → 同样 fatal

### 非空表 dim 变更路径

- 在 1024 dim 下 indexer 跑出 12 行数据后，把 env 改回 1536 重启
- 启动 fatal，日志含 `table has 12 rows; refusing to ALTER`
- 验证 server 不进入服务状态（pid 退出）

---

## P 级附加：风险评估

| 风险 | 概率 | 影响 | 缓解 |
|---|---|---|---|
| R1: ensureVectorDim SQL 拼写错（注入风险） | 低 | 严重 | table/column 名是代码里写死的字面量，dim 是 int 类型，无外部输入 |
| R2: ALTER 在大表上阻塞业务 | 当前为 0（表空），未来变高 | 中 | 文档警告 + 非空表 fatal 防止误触 |
| R3: 多副本并发 ALTER | 低（smoke 单副本） | 低 | pg 表锁串行执行，idempotent |
| R4: 启动 fatal 导致服务不可用 | 中 | 严重 | 这是预期行为；alerting 应当抓 fatal 日志并通知 operator |
| R5: provider 实际返回 dim ≠ cfg.Dimensions | 低（已 Matryoshka 协议约定） | 中 | embedder 反序列化/INSERT 时报错暴露 |
| R6: pgvector 跨维度 ALTER 在某些版本不支持 | 低 | 中 | 本任务策略只对空表 ALTER，pgvector v0.4+ 对空表 ALTER 一直支持 |

## P 级附加：回滚方案（操作清单）

**场景 A：发现 commit 引入 bug，需立即回滚**

```bash
git revert <commit-hash>
git push origin <branch>
# 重启 server，启动期会再次 ensureVectorDim → 把列宽 ALTER 回 1536（若 cfg.Dimensions=1536）
```

**场景 B：dim 已切到 1024，但 provider 出问题需要切回 1536**

```bash
# 1. 先停 server
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml stop server

# 2. 清空 embeddings 表（数据丢失：可接受，因为可重新 indexer 跑）
PGPASSWORD=postgres psql -h localhost -p 5533 -U postgres -d codescalpel \
  -c "TRUNCATE diagram_embeddings; UPDATE diagram_index_jobs SET status='pending', completed_at=NULL;"

# 3. 改 EMBEDDING_DIMENSIONS=1536 + 重启
```

## P 级附加：灰度/分批建议

- 本变更是 **schema 兼容更新**（旧 `vector(1536)` 表会被无损 ALTER 到新 dim 或保持原状），无须灰度
- 上线顺序：feat/draw-v3-agent-redesign → main 一次性合入即可
- 若未来 prod 真有大量 embedding 数据，dim 调整应当走「双写 + cutover」而非启动 ALTER；此约束写进文档

## P 级附加：监控观察点

- 启动日志关键字：`Vector column dim aligned` / `Vector column dim already aligned` / `dim mismatch in ... rows`
- runner 失败率指标：`pkg/diagramsets/runner.go` 已有 slog.WARN，建议未来加 prometheus counter `diagram_indexer_jobs_failed_total{reason="..."}`
- pgvector 列宽快速检查 SQL：
  ```sql
  SELECT atttypmod FROM pg_attribute
   WHERE attrelid = 'diagram_embeddings'::regclass AND attname = 'vector';
  ```
  返回 N 即列宽 = N；返回 -1 即 unbounded（异常状态，说明 ALTER 没跑到）。

---

## 关联记忆

- [[api-key-file-format]]
- [[feedback_llm_creds_handling]]
- [[project_draw_v2_status]]
