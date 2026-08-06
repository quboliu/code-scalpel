# 现状分析

## 当前实现位置

- `pkg/api/doccreation/service.go`
  - import `generationruntime`
  - `Service.llm generationruntime.CompletionProvider`
  - `WithLLM(provider generationruntime.CompletionProvider, model string)`
- `pkg/api/doccreation/distill.go`
  - import `generationruntime`
  - `completeRawLLMWithModel` 构造 `generationruntime.CompletionRequest`
  - 读取 `generationruntime.CompletionResult.Content` 与 `Model`
- `pkg/api/doccreation/summary.go`
  - 通过 `completeRawLLMWithModel` 复用同一 provider
- `pkg/api/doccreation/distill_test.go`
  - fake provider 直接实现 `generationruntime.CompletionProvider`
- `pkg/api/router.go`
  - `docCreationService.WithLLM(dsClient, docExtractionModel)`

## 关键路径

1. router 创建 DeepSeek client。
2. `WithLLM` 注入到 `doccreation.Service`。
3. `DistillParadigm` / `ParadigmTurn` / summary 后台任务调用 `completeRawLLMWithModel`。
4. service 组装 system/user prompt 与 model。
5. generation provider 返回 raw content 与 actual model。

## 已知问题

当前 seam 是 shallow interface：

- Doc Workbench 的蒸馏和摘要只需要“给 system/user prompt 取一次文本 completion”，但 interface 暴露了 generation Module 的完整 request/result 类型。
- 测试 fake 必须 import `pkg/generation`，说明测试 surface 没有和 doccreation 自身需求对齐。
- 若 generation provider request 后续为 agent/tool-use 扩展字段，Doc Workbench service 会被迫知道这些字段。

## 上下游影响

- 上游：`pkg/generation` 不变。
- 下游：蒸馏、摘要、router 注入行为不变。
- 收口后：`pkg/generation` 只出现在 `completion_adapter.go`、adapter 测试和 router 构造真实 provider 的上下文。
