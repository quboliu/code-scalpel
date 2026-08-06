# 现状分析：P1 后端核心接入点

现有分析 worker 在 `pkg/worker` 的 job 成功路径中完成 `MarkSuccess` 后，会通知项目缓存、触发 `InsightsPrebuilder`，并保留旧的可选 `EmbeddingGenerator` 钩子。这里是 ADR 0020 选定的分析成功接缝，但当前没有产物编排接口，也没有 `artifact_runs` 单轨运行登记。

现有队列底座是 `jobs` 表，`pkg/queue` 的分析 worker 按 `language` 出队并使用 PostgreSQL `FOR UPDATE SKIP LOCKED`。`JobType` 已存在但只覆盖 `code_analysis` 与 `diagramset_index`。generation worker 当前只轮询 `generation_runs`，没有消费 `jobs` 表中的 generation 类 job，因此 P1 需要新增 artifact processor，让 generation 模式同时处理 `artifact.*` job type，避免分析 worker 内联执行 LLM/embedding 任务。

Neo4j 已有实体向量基础设施：`EnsureVectorIndex`、`GetEntityTextsForEmbedding`、`WriteEmbeddings`，但旧 `AutoEmbedder` 一次取固定 1000 条，错误时跳过批次，不符合本趟要求的按页流式、provider 不可用即失败可重试、同分析版本幂等登记。`writer.go` 有 `writeBatches` 基建，适合把 embedding 写回收敛为批量 UNWIND 写入。

术语册模型与包均不存在。可复用的数据源包括 Neo4j 可视层实体、`project_space_items` + `project_space_revisions` 中项目 Space 的 README/markdown 内容，以及 generation 侧 `CompletionProvider` / DeepSeek provider。当前没有导出文件和 API，本趟只落结构化 `lexicon_terms` 与 `artifact_runs` 产物引用字段，P2 再补双形态导出与路由。

数据库迁移当前由 `cmd/server/main.go` 的 `AutoMigrate` 集中注册。新增 `ArtifactRun` 与 `LexiconTerm` 必须加入该列表；worker 进程不负责迁移。Prometheus 指标集中在 `pkg/metrics`，新增 artifact 指标应保持同一 namespace 与 promauto 风格。
