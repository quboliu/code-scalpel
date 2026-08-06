# 05 交付 · QA cutover 前补齐对等（零降级）

## 任务目标
把降级审查确认的 QA 检索能力等价迁移进统一 QA 循环，cutover 前补齐对等，零降级。仍全在 `UNIFIED_QA_ENABLED` flag 后，不破坏已完成的统一契约 + QA 面板类型安全重写。

## 已完成项

### A. HybridRetriever 暴露成统一循环 tool（一次补 #1 向量/语义检索 + #2 RRF 融合）
- 新增 `pkg/agent/tools/hybrid_retrieve.go`：`HybridRetrieveTool` 是 `rag.HybridRetriever.Retrieve()` 的薄适配，**未重写**任何向量/RRF 逻辑。
- 依赖同源：`router.go` 用与 ragPipeline 同一个 `r.neo4jClient` + `embProvider` 构造 retriever 并注册（始终注册，即使无 embedding 凭证——`Retrieve` 自动跳过向量腿，退关键词+图，不报错）。
- 白名单：`engine.go QAGraphToolNames` append `hybrid_retrieve`，QA 统一循环（按 `skill_allowed_tools` 过滤 registry）可调。
- typed 结果：tool 返回 `*rag.HybridRetrieveResult{Results, Meta}`，经 `StepCompleteData.Result` typed 通道流给面板。
- 面板映射（恢复检索指标行）：`unified_qa_panels.go` type-switch 该具体类型 → Results 映射进 sources；Meta 映射进 pipeline 面板的向量/关键词/图/RRF 行（与旧 `pipeline.go:59-90` 同名同 channel 同 hit_count+duration_ms，排序在工具/合成步骤前）。

### B. cypher-only 兜底（#4）
- `AskQuestionStreamUnified` 在 `RunQA` 失败（统一循环起不来）时，回落 `askQuestionCypherOnlyStream`——复用既有 `askQuestionCypherOnly`（text-to-Cypher → 执行 → 经 eventCb 发 delta + done/cypher 表），对等旧 `AskQuestion` 优先链降级。conversation 事件先发，兜底轮仍挂同一 thread。

## 逐项零降级确认
- #1 向量/语义检索：等价补齐（复用 Retrieve，未重写）。
- #2 RRF 三路融合：等价补齐（复用 RRFFuse3 + RetrievalMetadata，指标行原样恢复）。
- #4 cypher-only 兜底：等价补齐（复用 askQuestionCypherOnly）。

## 验证
- `go build ./...` + `go vet ./...` 全过；`go test ./pkg/api/graph/... ./pkg/agent/... ./pkg/rag/...` 全 ok。
- 真实形状单测：tool（5 例）、面板 hybrid 映射 + 向量不可用降级（2 例）、cypher-only 兜底（2 例）全 PASS。详见 `04-verification-step2-qa-parity.md`。

## 变更文件
- `pkg/rag/retriever.go`（+HybridRetrieveResult）
- `pkg/agent/tools/hybrid_retrieve.go`（新）+ `hybrid_retrieve_test.go`（新）
- `pkg/agent/engine.go`（白名单）
- `pkg/api/graph/unified_qa_panels.go` + `unified_qa.go` + `service.go`
- `pkg/api/router.go`（注册）
- `pkg/api/graph/unified_qa_panels_test.go`（追加）+ `unified_qa_fallback_test.go`（新）

## 闭环结论
A + B 两块均落地并通过真实形状单测；#1/#2/#4 三项降级已逐项等价补齐（零降级），全部为复用既有实现、无重写。改动 additive，flag 关闭即整体回退旧路。live 端到端检索验收（需 neo4j + embedding）留待统一 cutover 时执行——本环境约束禁止 docker/live。
