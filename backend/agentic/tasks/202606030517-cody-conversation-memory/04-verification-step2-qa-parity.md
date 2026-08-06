# 04 验证 · QA cutover 前补齐对等（零降级）

## 构建 / 静态检查
- `go build ./...` → 通过（BUILD_EXIT=0）
- `go vet ./...` → 无输出（通过）

## 单测（真实形状）
- `go test ./pkg/api/graph/... ./pkg/agent/tools/... ./pkg/rag/...` → 全 ok
- `go test ./pkg/agent/...` → 全 ok（含 `TestQAGraphToolNamesAreKnownTools` 守卫，自动覆盖新增 `hybrid_retrieve`）

新增并通过的真实形状单测：

| 测试 | 验证点 |
| --- | --- |
| `TestHybridRetrieveToolMetadata/Validate/NilRetrieverErrors/RegisterHybridRetrieveToolSkipsNil/ResultShape`（`pkg/agent/tools`） | tool 身份/能力/arg 契约/nil 兜底/注册幂等/typed 结果形状 |
| `TestPanelHybridRetrieveBackfillsSourcesAndRetrievalRows`（`pkg/api/graph`） | 真实 `*rag.HybridRetrieveResult` → sources（1:1 映射）+ pipeline 检索行（向量/关键词/图/RRF，真实 hit_count+duration_ms，排序在工具/合成步骤前），恢复旧 rag.Pipeline 行 |
| `TestPanelHybridRetrieveVectorUnavailableSkipsVectorRow` | VectorHits==0（embedding 不可用）时省略向量行，仍出关键词+图+RRF，对等旧路降级行为 |
| `TestUnifiedQAFallsBackToCypherOnlyWhenLoopUnavailable` | RunQA 失败 → 先发 conversation 事件 → 回落 cypher-only，错误被包成「loop+fallback」复合错误（证明走了兜底分支而非裸返 RunQA 错误）；日志实证 `falling back to cypher-only QA` |
| `TestUnifiedQACypherOnlyStreamGatesOnLLMProvider` | 无 llmProvider 时优雅报错、不 panic、不发半截 SSE（复用 askQuestionCypherOnly 的前置检查） |

## 逐项零降级确认

- **#1 向量/语义检索** → 已补：`hybrid_retrieve` tool 直接复用 `rag.HybridRetriever.Retrieve()`（向量 `embeddingProvider.Embed` + `neo4jClient.VectorSearch`），未重写。已加入 `QAGraphToolNames` 白名单，QA 统一循环可调。
- **#2 RRF 三路融合** → 已补：同一 `Retrieve()` 内的 `RRFFuse3` + `RetrievalMetadata` 原样复用；metadata 经 typed 通道映射进 pipeline 面板的向量/关键词/图/RRF 行（与旧 `pipeline.go:59-90` 同名同 channel 同指标）。
- **#4 cypher-only 兜底** → 已补：`AskQuestionStreamUnified` 在 `RunQA` 失败时回落 `askQuestionCypherOnlyStream`（复用 `askQuestionCypherOnly`，未重写），对等旧 `AskQuestion` 优先链 agentQA > ragPipeline > cypher-only。

## 未做（受限说明）
- 未跑 docker/live（约束禁止）。tool 的端到端 Retrieve 命中真实 neo4j 的检索行为依赖 live DB，本轮以 `pkg/rag` 既有 retriever 行为 + 本轮 tool/panel 单测覆盖；live 验收留待 cutover 时统一进行。
- 已知前置：native loop 的 `dispatchTool` 当前不把 typed result 挂上 `StepCompleteData.Result`（仅 planner 路挂），此为已 land 的 QA 面板重写的既有边界，非本任务范围；本任务沿用该重写约定，单测在面板层以真实 typed 值直接驱动断言。
