# 现状分析

## 当前实现位置

- `pkg/api/artifact/handler.go`
  - import `generationapi`。
  - `CreateRevision` 在错误分支中直接匹配 `generationapi.ErrGenerationNotAuthorized`、`ErrGenerationArtifactNotFound`、`ErrGenerationDiagramSetNotFound` 等。
  - 成功时直接调用 `generationapi.ToGenerationRunResponse(run)`。
- `pkg/api/artifact/service.go`
  - 已有 `RevisionRunCreator` seam，但该 interface 返回的错误仍可能是 generation sentinel。
- `pkg/api/router.go`
  - 直接将 `generationService` 传给 artifact service。
- `pkg/api/generation/dto.go`
  - `GenerationRunResponse` 包含 run id、project、diagram set、source job、request config、context plan 等字段。

## 关键路径

1. handler 接收 artifact revision 请求。
2. handler 调用 artifact service。
3. artifact service 调用 `RevisionRunCreator`。
4. generation service 创建 revision run 并返回 generation sentinel 或 run model。
5. handler 直接按 generation sentinel 映射 HTTP 错误，或使用 generation response mapper 输出 JSON。

## 已知问题

- handler 的 interface 过宽：为了一个 artifact revision endpoint，必须知道 generation module 的错误枚举和 DTO mapper。
- error mapping 缺少 locality：generation 错误含义散落在 artifact handler 中。
- response contract 的 owner 不清晰：artifact endpoint 返回 generation response，但没有 artifact 侧 DTO 说明。

## 上下游影响

- 上游：router service wiring。
- 下游：前端和调用方依赖 revision endpoint 的 JSON 字段。
- generation module：仍负责创建 run，不改变 implementation。

## 可保留点

- `GenerationRun` model 仍作为 revision 创建结果的内部返回类型。
- handler 的 HTTP status 和 message 保持不变。
- generation module 的 DTO 和 handler 不需要改。
