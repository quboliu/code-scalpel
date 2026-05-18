# 02 现状分析 — embedding dim 可配置

## 文档信息

- Task ID: `202605172247-embedding-dim-configurable`
- 上游需求文档: `01-requirements.md`
- 创建日期: 2026-05-17

## 当前实现位置盘点

### 硬编码维度的源头（要改）

**`internal/models/diagram_set.go:73-82`**

```go
type DiagramEmbedding struct {
    DiagramID uuid.UUID            `gorm:"type:uuid;primaryKey" json:"diagram_id"`
    Kind      DiagramEmbeddingKind `gorm:"size:16;primaryKey" json:"kind"`
    Model     string               `gorm:"size:64;primaryKey" json:"model"`
    Dim       int                  `gorm:"not null" json:"dim"`
    Vector    pgvector.Vector      `gorm:"type:vector(1536)" json:"-"`  // ← 硬编码
    IndexedAt time.Time            `gorm:"autoCreateTime" json:"indexed_at"`
}
```

GORM tag 是编译期常量，没法直接读 `cfg.Embedding.Dimensions`。这就是为什么 `EMBEDDING_DIMENSIONS` env 即使设到 1024，pgvector 列仍是 1536。

注意 `Dim int` 字段是 per-row 的实际向量长度（embedder 写入时填的真实 dim），跟列宽**不同**——列宽只决定能否存得下，dim 字段决定 cosine 距离比较时如何对齐。这两个值应当一致，但目前列宽强制 1536，导致非 1536 维 provider 写入直接 `ERROR: expected 1536 dimensions, not <N>`。

### 配置入口（无需改结构，只加校验）

**`internal/config/config.go:49-56`**

```go
type EmbeddingConfig struct {
    Provider   string `env:"EMBEDDING_PROVIDER" envDefault:"openai"`
    Model      string `env:"EMBEDDING_MODEL" envDefault:"text-embedding-3-small"`
    BaseURL    string `env:"EMBEDDING_BASE_URL" envDefault:"https://api.openai.com/v1"`
    APIKey     string `env:"EMBEDDING_API_KEY" envDefault:""`
    Dimensions int    `env:"EMBEDDING_DIMENSIONS" envDefault:"1536"`
}
```

`Dimensions` 字段定义已经存在；本任务要加 `Validate()` 方法校验 ∈ [1, 16000]。

### embedder 请求侧（无需改）

**`pkg/generation/embedding.go:118-120`**

```go
type embedRequest struct {
    Model      string   `json:"model"`
    Input      []string `json:"input"`
    Dimensions int      `json:"dimensions,omitempty"`  // 已支持
}
```

embedder 已经把 `cfg.Embedding.Dimensions` 当 payload 发给 provider。OpenAI text-embedding-3-* 真支持这个参数做 Matryoshka 缩放；其他 provider 多数 ignore（返回 model 原生维度）。本任务**不**保证 dim 缩放被 provider 接受，只保证 schema 列宽与配置一致；如果 provider 实际返回维度跟配置不一致，embedder 会在反序列化时报错暴露。

### AutoMigrate 锚点（要插 ALTER 兜底）

**`cmd/server/main.go:67-110`**

```go
// 现有：先 CREATE EXTENSION vector
if err := db.Exec("CREATE EXTENSION IF NOT EXISTS vector").Error; err != nil { ... }

// 然后 AutoMigrate（含 DiagramEmbedding）
if err := db.AutoMigrate(
    ...,
    &models.DiagramEmbedding{},
    ...,
); err != nil { ... }
slog.Info("Database migration completed")

// ← 这里插入 ALTER 兜底：检测 vector 列宽，若与 cfg.Dimensions 不一致则 ALTER
```

GORM AutoMigrate 行为复习：**只 ADD column，从不 ALTER 现有 column**。所以即使我把 model tag 改成不带具体维度，AutoMigrate 也不会改已有列的类型。必须显式跑原生 `ALTER TABLE diagram_embeddings ALTER COLUMN vector TYPE vector(N) USING ...`。

### 涉及到 dim 的下游

**`pkg/diagramsets/indexer.go:18-...`**：indexer 用 `EmbeddingProvider` 接口写入 `diagram_embeddings.Vector`，写入时不感知列宽，只把 `provider.Embed()` 返回值塞进去。列宽不够会被 pgvector 直接拒绝（`ERROR: expected N dimensions, not M`），导致 indexer job 失败。这就是上一轮 smoke 看到的 `status=404` 之后再加 /v1 又看到的 dim 错误前置阶段。

**`pkg/api/diagramset/service.go::SearchSimilar`**：风格 / 内容相似搜索用 `<=>` cosine 距离运算符，需要查询向量维度跟列宽完全一致。本任务保证两边都来自同一 `cfg.Dimensions`，所以查询侧不用改。

## 数据流（V6 真向量入库）

```
.api_key (EMBEDDING= ...) 
   ↓ awk shell 替换
docker compose env (EMBEDDING_DIMENSIONS=1024)
   ↓ env caarlos0/env 解析
cfg.Embedding.Dimensions = 1024
   ↓ NewOpenAIEmbeddingClient(cfg.Embedding)
embedder.dimensions = 1024
   ↓ runner pick up pending job
indexer 调 provider.Embed() → []float32 len=1024
   ↓ INSERT INTO diagram_embeddings (vector, dim, ...) VALUES (...)
pgvector 校验: vector column 当前是 vector(1536), 1024 ≠ 1536 → ERROR  ← 这里炸
```

修后路径：

```
cfg.Embedding.Dimensions = 1024
   ↓ main.go AutoMigrate 后跑 ensureVectorDim(db, "diagram_embeddings", "vector", 1024)
   ↓ 检测当前列宽（pg_attribute / information_schema）
   ↓ 若不等于 1024 → ALTER TABLE ... TYPE vector(1024) USING vector::text::vector(1024)
   ↓ slog.Info "embedding dim aligned to 1024"
runner 拿 job, indexer 调 provider.Embed() → []float32 len=1024
   ↓ INSERT → pgvector 接受
```

## 已知问题与待规避

### Q1: ALTER COLUMN TYPE 在大表是阻塞 DDL

pgvector cast 跨维度需要重写每一行。当前 `diagram_embeddings` 在所有部署里都是 0 行（带凭证 V6 一直没跑通），所以本任务不构成性能问题；但要在 `03-design.md` 写明：未来 prod 表非空时要走另外的迁移路径。

### Q2: GORM AutoMigrate 与原生 ALTER 的执行顺序

ALTER 必须在 AutoMigrate **之后**（确保表已存在）；同时必须在 `EnsureSystemDiagrams` **之前**（不然如果之前的 dim 跟新 dim 冲突，seed 时 enqueue 的 jobs 跑起来会立刻在 indexer 写入阶段失败）。锚点就在 main.go:110 `slog.Info("Database migration completed")` 之后、main.go:143 `EnsureSystemDiagrams` 之前。

### Q3: 多副本部署下的 ALTER 风暴

如果用 k8s 跑 N 个 server 副本，启动期都跑 ALTER 会出现：

- 第一个副本拿到表锁、ALTER 完成
- 其他副本检测到列宽已经正确、no-op 通过

ALTER 本身是 idempotent 的（pg 会判同类型 no-op），但锁竞争可能让后续副本启动延迟。本任务限于 smoke 场景（单副本），写文档警告即可。

### Q4: 维度从大→小且表非空时的数据损失

pgvector cast `vector(1536)::text::vector(1024)` 实际行为：报错 `cannot cast vector(1536) to vector(1024)`（pgvector 没实现跨维度 cast）。所以「表非空且 dim 不匹配」场景下，naive ALTER 会失败。本任务策略：检测到表非空 + dim 不匹配时，**fatal 退出**并提示「请 operator 手动决定是 drop 还是 dump 数据」。

### Q5: 现存生产数据

当前 `feat/draw-v3-agent-redesign` 分支 + main 分支都还没有任何 prod 实例跑过 `diagram_embeddings`，所以本任务上线时不会撞到 Q4 的 fatal 场景。但未来切 dim 的运维必须遵循「先 dump → drop 表 → 改 dim → 重启自动 recreate → 重新 reindex」的标准流程。

## 上下游影响清单

| 受影响项 | 类型 | 影响 |
|---|---|---|
| `diagram_embeddings` 表 schema | DB | 列类型从 `vector(1536)` 变可配置 |
| `internal/models/diagram_set.go` | code | 去掉 vector tag 中的维度字面量 |
| `cmd/server/main.go` | code | AutoMigrate 后插入 ensureVectorDim |
| `internal/config/config.go` | code | EmbeddingConfig 增加 Validate() |
| `cfg.Embedding.Dimensions` 默认值 | config | 保持 1536（向后兼容） |
| `.env.example` | docs | 加 dim 调整示例 |
| `docs/draw-user-guide.md` | docs | 加 dim 调整章节 |
| smoke compose `EMBEDDING_DIMENSIONS` | config | 已经透传，本次不动 |
| pkg/diagramsets/indexer.go | code | 不动（接口语义不变） |
| pkg/api/diagramset/service.go | code | 不动 |
| pkg/generation/embedding.go | code | 不动 |

## 关联记忆

- [[api-key-file-format]]
- [[feedback_llm_creds_handling]]
- [[project_draw_v2_status]]
