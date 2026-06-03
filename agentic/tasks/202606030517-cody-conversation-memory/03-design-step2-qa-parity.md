# 03 方案设计 · QA cutover 前补齐对等（零降级）

任务级别：A（多文件改动，公共 QA 路径）。
约束：仍全在 `UNIFIED_QA_ENABLED` flag 后；不破坏已完成的统一契约 + QA 面板类型安全重写；绝不 docker/live。

## 一、要补齐的降级项（降级审查结论，file:line 已核）

| 编号 | 降级能力 | 旧路位置 | 统一路缺口 |
| --- | --- | --- | --- |
| #1 | 向量/语义检索 | `pkg/rag/retriever.go:104` `HybridRetriever.Retrieve()` 并发向量(`embeddingProvider.Embed`+`neo4jClient.VectorSearch`) | 统一循环 tool 集只有 cypher/名字模糊/热点，无向量检索 |
| #2 | RRF 三路融合 | `pkg/rag/reranker.go RRFFuse3` + `RetrievalMetadata{VectorHits,VectorMs,...}` | 无等价能力 |
| #4 | cypher-only 兜底 | `service.go:972-989` agentQA > ragPipeline > `askQuestionCypherOnly` | `unified_qa.go` 路 RunQA 失败无显式兜底 |

## 二、方案：把 HybridRetriever 暴露成统一循环的 tool（一次补 #1+#2）

### 2.1 复用而非重写（硬性标准）

- 新增 `hybrid_retrieve` tool（`pkg/agent/tools/hybrid_retrieve.go`），**直接复用 `pkg/rag.HybridRetriever.Retrieve()`**，不重写向量/RRF 逻辑。
- 依赖来源：tool 持有一个 `*rag.HybridRetriever`，由 `RegisterHybridRetrieveTool(registry, retriever)` 注入；retriever 在 `router.go` 用**与 ragPipeline / agentQAPipeline 同源**的 `r.neo4jClient` + `embProvider`（`generationruntime.NewOpenAIEmbeddingClient(r.cfg.Embedding)`）构造（line 912-916 已有 `qaRetriever`，直接复用同一个对象）。
- 导入方向无环：`tools → rag → agent`（agent 不 import tools，rag 不 import tools），故 `pkg/agent/tools` 可 import `pkg/rag`。

### 2.2 typed 结果经已建好的 typed 通道流给面板

- tool `Execute` 返回 concrete 类型 `*rag.HybridRetrieveResult{Results []rag.RetrievalResult, Meta *rag.RetrievalMetadata}`（新增到 `pkg/rag`，与检索结果同包，真实形状）。
- 该 concrete 值经 `StepCompleteData.Result`（typed 通道，QA 面板重写已加）流到 `unified_qa_panels.go`。
- 在 `observeStepComplete` 的 type-switch 增加一个 case：`*rag.HybridRetrieveResult` →
  - 把 `Results` 映射进 sources（`emitRetrieval`），de-dup 复用现有 `addSourceRow`；
  - 把 `Meta`（VectorHits/VectorMs/KeywordHits/KeywordMs/GraphHits/GraphMs/FusedTotal/FusionMs）映射进 **pipeline 面板的检索行**——恢复旧 `pipeline.go:59-90` 那几行（向量语义检索/全文关键词检索/图谱邻居扩展/三路 RRF 融合，channel=vector/keyword/graph/rerank，带 HitCount+DurationMs）。

  实现方式：qaPanels 新增 `retrievalSteps []map[string]any` 字段，hybrid case 把检索行写进去；`flushPipeline` 把 `retrievalSteps` 排在工具步骤前、合成步骤前一并 flush（与旧路把检索行排在 LLM 行前一致）。

### 2.3 embedding 不可用优雅降级

- `HybridRetriever.Retrieve` 本身已对 `embeddingProvider == nil || !Available()` 跳过向量路（retriever.go:119），只跑关键词+图，不报错。
- 故 tool 即使 embProvider 为 nil 也不崩；router 在 embProvider 不可用时**仍注册** tool（retriever 用 nil embProvider 构造），保证 QA 循环始终能调，行为与旧 HybridRetriever 一致（VectorHits=0，退关键词+图）。

### 2.4 加进 QA tool 白名单

- `engine.go QAGraphToolNames` append `"hybrid_retrieve"`。
- 注册：`router.go` 在构造 `qaRetriever` 后调 `agenttools.RegisterHybridRetrieveTool(registry, qaRetriever)`（qaRetriever 即使 embProvider nil 也构造）。
- 白名单守卫测试 `TestQAGraphToolNamesAreKnownTools` 自动覆盖新名字。

## 三、方案：cypher-only 兜底（#4）

- `AskQuestionStreamUnified`：`RunQA` 返回 err 时（统一循环不可用/创建会话失败），回落 `askQuestionCypherOnlyStream`（等价 `askQuestionCypherOnly` 的流式封装：跑一次 text-to-Cypher → 执行 → 经 eventCb 发 delta + done/cypher 表）。
- `relayUnifiedQAEvents` 收到 loop `error` 事件时：已 emit error；保持现状（loop 内部失败 ≠ 统一路不可用，旧 agentQA 失败也是直接报错，对等）。兜底针对的是「统一路本身起不来」，与旧链 `AskQuestion` 的「优先链降级」对等。
- 兜底复用 service 既有 `llmProvider`/`neo4jClient`/`llmModel`/`buildQASystemPrompt`/`extractCypherFromResponse` 等，不重写。

## 四、变更点清单

| 文件 | 变更 |
| --- | --- |
| `pkg/rag/retriever.go`（或新 `pkg/rag/hybrid_result.go`） | 新增 `HybridRetrieveResult` 类型 |
| `pkg/agent/tools/hybrid_retrieve.go`（新） | `HybridRetrieveTool` + `RegisterHybridRetrieveTool` |
| `pkg/agent/engine.go` | `QAGraphToolNames` append `hybrid_retrieve` |
| `pkg/api/graph/unified_qa_panels.go` | type-switch case + `retrievalSteps` + `flushPipeline` 合并 |
| `pkg/api/graph/unified_qa.go` | `AskQuestionStreamUnified` RunQA 失败回落 cypher-only 流式 |
| `pkg/api/graph/service.go` | 新增 `askQuestionCypherOnlyStream`（复用 cypher-only 逻辑） |
| `pkg/api/router.go` | 注册 hybrid_retrieve tool（同源 deps） |

## 五、验证

- `go build ./...` + `go vet ./...`
- `go test ./pkg/api/graph/... ./pkg/agent/... ./pkg/rag/...`
- 真实形状单测：hybrid_retrieve tool Execute（真实 HybridRetriever + nil embProvider 降级）；面板 `*rag.HybridRetrieveResult` → sources + 检索行映射；cypher-only 兜底路径。

## 六、回滚

flag `UNIFIED_QA_ENABLED=false` 即整体回退旧 agentQAPipeline；tool 注册是 additive，旧路不受影响。
