# 需求分析

## 背景

Doc Workbench 有两类 Document AI completion 使用点：

- 写作范式蒸馏 / 精修 / 自动选源
- Document summary 后台生成

当前 `doccreation.Service` 直接持有 `generation.CompletionProvider`，并在 `distill.go` 构造 `generation.CompletionRequest`、读取 `generation.CompletionResult`。这让 Doc Workbench 的蒸馏/摘要流程知道了 generation Module 的 provider interface 与 request/result 结构。

## 目标

- `pkg/api/doccreation/service.go` 与 `distill.go` 不再 import `pkg/generation`。
- `doccreation` 定义本地 `DocumentCompletionProvider`、request、result 类型。
- 新增 adapter，把 `generation.CompletionProvider` 转成 `DocumentCompletionProvider`。
- router 通过 adapter 注入 DeepSeek provider。
- 蒸馏、范式精修、自动选源、Document summary 行为保持。

## 非目标

- 不改 prompt 内容、模型默认值或 prompt 读取策略。
- 不改 `pkg/generation` provider interface。
- 不改 agent runner / unified agent harness。
- 不改 HTTP route、request body、response JSON。
- 不处理 GitHub/Dependabot 安全告警。

## 用户故事

1. 作为维护者，我希望 Doc Workbench 只表达“完成一次 Document AI 文本补全”的 interface，而不直接依赖 generation provider 的 request/result 结构。
2. 作为测试维护者，我希望 distill tests 的 fake provider 实现 doccreation-local interface，不需要 import `pkg/generation`。
3. 作为集成者，我希望 router 仍能用真实 DeepSeek client，保持现有蒸馏与摘要能力。

## 输入与输出

- 输入：`Service.llm generation.CompletionProvider`、`WithLLM`、`completeRawLLMWithModel`、distill tests 的 fake provider、router DeepSeek 注入。
- 输出：doccreation-local completion interface、generation adapter、更新后的 tests 与任务文档。

## 影响范围

- 后端代码：
  - `pkg/api/doccreation/service.go`
  - `pkg/api/doccreation/distill.go`
  - `pkg/api/doccreation/distill_test.go`
  - `pkg/api/doccreation/completion_adapter.go`
  - `pkg/api/doccreation/completion_adapter_test.go`
  - `pkg/api/router.go`
- 不涉及数据库 schema、鉴权、部署脚本或前端。

## 约束

- `WithLLM` 可以保留方法名以降低调用点 churn，但参数类型必须改成本地 interface。
- 默认模型仍为 `deepseek-chat`。
- 空 provider、不可用 provider、空响应的错误语义保持。
- result model 为空时仍回退到 request model。

## 风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| adapter 漏字段 | prompt、model 或 content 传递不完整 | adapter 单元测试覆盖 request/result 字段 |
| test fake 变形 | 蒸馏行为测试失真 | fake 改为实现本地 interface，保留 request 捕获断言 |
| router 注入遗漏 | 线上无 LLM completion | router 用 `NewDocumentCompletionProvider(dsClient)` 注入 |

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | service/distill 不再依赖 `pkg/generation` | `rg` 确认 `service.go`、`distill.go` 无 `generationruntime` / `pkg/generation` |
| AC-2 | adapter 字段透传 | 新增 adapter 测试覆盖 model/system/user/content/model fallback |
| AC-3 | 回归通过 | `go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/generation`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server` 通过 |
