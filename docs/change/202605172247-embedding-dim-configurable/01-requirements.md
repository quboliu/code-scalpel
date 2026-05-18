# 01 需求分析 — embedding dim 可配置

## 文档信息

- Task ID: `202605172247-embedding-dim-configurable`
- 任务分级: P 级（数据库结构变更）
- 上游 task: `202605172145-draw-v3-agent-redesign`（已收口；其「带凭证 smoke」V6 真向量受本任务阻塞）
- 创建日期: 2026-05-17

## 需求背景

Draw V3 设计文档 `docs/change/202605172145-draw-v3-agent-redesign/03-design.md` 把 `EMBEDDING_DIMENSIONS` 列为环境变量级别的可配置项（默认 1536），目的是允许后续按需替换 embedding provider。

但实现阶段把 GORM 模型的 `pgvector` 列宽硬编码为 `vector(1536)`（见 `internal/models/diagram_set.go:78`），导致：

1. `EMBEDDING_DIMENSIONS` 只控制 embedder 发请求时的 payload，不影响数据库列宽。
2. 换 provider 时只要返回向量维度不是 1536，写入 pgvector 列就会失败。
3. 当前带凭证 smoke 选 SiliconFlow（主流 model `BAAI/bge-m3` dim 1024）时直接卡住——provider 自身没问题、key/url 都对，纯粹是 schema 不让写。

业界主流 OpenAI 兼容 embedding provider 的默认维度差异很大（OpenAI text-embedding-3-small=1536；SiliconFlow `BAAI/bge-m3`=1024；通义 `text-embedding-v3` 默认 1024、可缩放；智谱 `embedding-2`=1024、`embedding-3`=2048；Qwen3-Embedding 系列 1024/2560/4096）。把维度写死等于绑死了 provider。

## 目标

让 `EMBEDDING_DIMENSIONS` 真正成为「换 provider 唯一需要改的开关」，schema 自适应配置值；不重启迁移、不重写 ORM 层，只在 server 启动路径加一道兜底 ALTER。

### 子目标

- G1: 模型 GORM tag 不再写死 `vector(1536)`；schema 创建走启动期原生 SQL，由 `cfg.Embedding.Dimensions` 决定列宽。
- G2: AutoMigrate 之后跑一次「校准 ALTER」：如果 `diagram_embeddings.vector` 列宽与 `cfg.Embedding.Dimensions` 不一致，自动 ALTER 调整（小表场景下成本可忽略）。
- G3: 配置加上限值校验：dim ∈ [1, 16000]（pgvector 单列上限），越界直接 fatal，不让 server 带病启动。
- G4: 文档：换 provider 的标准步骤（改 `.api_key` / 改 `EMBEDDING_DIMENSIONS` env / 重启），写进 `docs/draw-user-guide.md` 或 `.env.example`。

## 非目标

- 不重写 embedder client（OpenAI 兼容协议本身已足够通用）。
- 不为不同 provider 写适配器（统一靠 OpenAI 兼容协议 + dim 参数）。
- 不在本任务做 dim 在线热切换（保持「改配置 → 重启 → ALTER」单向流程）。
- 不引入 dim 与 model 名的强一致校验（运行时若不一致由 embedder 报错暴露即可）。

## 输入输出

### 输入

- `EMBEDDING_DIMENSIONS` 环境变量（int）
- `EMBEDDING_MODEL`、`EMBEDDING_BASE_URL`、`EMBEDDING_API_KEY` 环境变量
- `.api_key` 文件（多 provider 多行格式，按 [[api-key-file-format]] 约定）

### 输出

- `diagram_embeddings.vector` 列以 `vector(cfg.Dimensions)` 形式存在
- server 启动日志包含「embedding dim aligned to N」或「dim mismatch detected, ALTER applied」记录
- 配置非法时（dim ≤ 0 或 dim > 16000）启动直接退出，并打印明确 error

## 影响范围

| 类别 | 涉及 |
|------|------|
| 代码 | `internal/models/diagram_set.go`（去 GORM tag 维度）、`cmd/server/main.go`（启动后 ALTER 兜底）、`internal/config/config.go`（dim 校验） |
| Schema | `diagram_embeddings.vector` 列类型 |
| 配置 | `.env.example`、`docs/draw-user-guide.md` 中 embedding 配置段 |
| 数据 | 现存 `diagram_embeddings` 行（当前 0 行，无数据损失风险） |
| 部署 | smoke compose 已经透传 `EMBEDDING_DIMENSIONS`，不需要改 yml |

## 约束条件

- C1: 必须兼容旧 schema —— 即使过往实例已经创建 `vector(1536)` 列，启动时也能自动 ALTER 到新 dim 而不丢现有行。
- C2: ALTER 必须用 USING 子句显式声明 cast（pgvector 跨维度需要显式 cast）；维度缩小时若有数据需先丢弃或拒绝（本任务策略：维度变化时若表为空就 ALTER，非空则要求人工介入避免误删数据）。
- C3: 启动期 SQL 一律使用 GORM 的 `db.Exec`，避免引入新依赖。
- C4: 凭证处理沿用 [[feedback_llm_creds_handling]]——任何 shell 命令不得 echo 凭证值。

## 风险点

- R1: ALTER COLUMN TYPE 在大表上会全表重写。当前表 0 行不是问题，但写进文档：未来若 prod 表已大，要走分批迁移（drop new column / 复制 / rename）。
- R2: 维度从大→小且表非空，pgvector cast 会丢失精度尾段；本任务策略「表非空时拒绝自动 ALTER，要求 operator 主动确认」。
- R3: 启动期 ALTER 失败导致 server 起不来 —— 需要明确 fatal vs warn 策略（本任务：fatal，理由是 dim 错配比 server 起不来后果更严重）。
- R4: 同 binary 跑多份不同 dim 配置的实例会互相 ALTER（多副本部署场景）。当前 smoke 是单副本，但需要文档警告。

## 验收标准

- A1: `internal/models/diagram_set.go::DiagramEmbedding.Vector` 的 GORM tag 不含具体维度（去掉 `(1536)` 字面量）。
- A2: server 启动后，`diagram_embeddings.vector` 列宽等于 `cfg.Embedding.Dimensions`，可用 `\d diagram_embeddings` 验证。
- A3: 设 `EMBEDDING_DIMENSIONS=0` 或负数或超过 16000 时，server 启动 fatal，error message 中含具体非法值。
- A4: 在 SiliconFlow `BAAI/bge-m3`（dim 1024）配置下，6 条 builtin 全部 indexer 成功（jobs 全 success），`diagram_embeddings` 表有 12 行（content + style 每条 builtin 一对）。
- A5: 在上面同样状态下，调用 `POST /api/v1/diagrams/search { intent: "similar", style_ref_id: <id> }` 返回非空 matches 数组。
- A6: 文档（`.env.example` 或 user-guide）含「换 provider 时怎么调 dim」的最少三行示例。
- A7: 表非空时维度变化场景下，server 启动应 fatal 并提示「请 operator 显式处理」，而非偷偷 ALTER 数据。
- A8: 全量 P 级 5 份交付文档落盘（01/02/03/04/05）+ commands.md + 单 commit 推送到 `feat/draw-v3-agent-redesign` 分支。

## 相关链接

- 上游设计：`docs/change/202605172145-draw-v3-agent-redesign/03-design.md`（§3 schema、§7 配置项）
- 上游收口：`docs/change/202605172145-draw-v3-agent-redesign/05-delivery.md`（V6 真向量被列为已知限制）
- pgvector 维度限制：单列 ≤ 16000（pgvector v0.6+ 默认）
- 关联记忆：[[api-key-file-format]]、[[feedback_llm_creds_handling]]
