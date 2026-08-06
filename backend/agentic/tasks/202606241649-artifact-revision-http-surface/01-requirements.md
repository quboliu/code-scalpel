# 需求分析

## 背景

上一切片已将 `artifact.Service` 对 `generation.Service` 的 direct concrete 依赖收口为 `RevisionRunCreator`。但 `artifact.Handler` 仍直接 import `pkg/api/generation`，用于 revision endpoint 的错误枚举和 `ToGenerationRunResponse`。这让 artifact 的 HTTP 表面继续泄露 generation module 的 response / error 语言。

## 目标

- 将 artifact revision HTTP handler 对 generation module 的直接依赖收口到 artifact module 内部 adapter。
- 保持现有 `POST /artifacts/:id/revisions` 的 JSON 响应结构不变。
- 让 handler 只处理 artifact module 自己的错误 sentinel 和 response DTO。
- 为 revision 错误映射与 response DTO 补充最小测试。

## 非目标

- 不改 generation module 的 revision 创建 implementation。
- 不改 HTTP route、请求体、状态码或 JSON 字段名。
- 不重构 generation 自身的 response DTO。
- 不处理安全漏洞告警。

## 用户故事

作为维护者，我希望 artifact handler 的 interface 使用 artifact 语言，不需要理解 generation module 的全部错误枚举和 response mapper。这样后续调整 generation 内部实现时，不会继续扩散到 artifact HTTP 表面。

## 输入输出

- 输入：artifact revision handler、generation run response DTO、generation revision 错误 sentinel、router service wiring。
- 输出：artifact revision response DTO、generation-to-artifact revision adapter、handler 错误映射收口、测试与验证记录。

## 影响范围

- `pkg/api/artifact/handler.go`
- `pkg/api/artifact/dto.go`
- `pkg/api/artifact/service.go`
- `pkg/api/artifact/service_m2_test.go`
- `pkg/api/router.go`
- `agentic/tasks/202606241649-artifact-revision-http-surface/`

## 约束

- 遵守 `AGENTS.md`：先分析、设计，再实施与验证。
- 文档使用新加坡中文。
- 不扩大到 generation package 内部重构。
- 保持既有前端 / 调用方看到的 response JSON 不变。

## 风险

- 复制 response DTO 时若字段遗漏，会破坏 artifact revision response contract。
- 错误 sentinel 映射若不完整，可能改变 HTTP 状态码。
- router 注入 adapter 若遗漏，generation 错误不会翻译成 artifact 错误。

## 验收

- `pkg/api/artifact/handler.go` 不再 import `pkg/api/generation`。
- artifact revision response JSON 字段与现有 generation run response 等价。
- generation revision 错误在 adapter 中转换为 artifact revision 错误。
- handler 只匹配 artifact 错误 sentinel。
- `go test -count=1 ./pkg/api/artifact`、相关 API 包测试和 `go build ./cmd/server` 通过。
