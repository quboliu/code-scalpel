# 现状分析

## 当前实现位置

- `pkg/api/doccreation/references.go`
  - `type Reference = composerctx.Reference`
  - `type CommandInvocation = composerctx.CommandInvocation`
  - `applyComposerContextToPlanReq` 返回 `*composerctx.CommandResult`
  - `supportedDocComposerReferences` 把 alias 类型再组装成 `composerctx.Reference`
- `pkg/api/doccreation/dto.go`
  - `CreatePlanRequest.References []Reference`
  - `CreatePlanRequest.Command *CommandInvocation`
- `pkg/api/doccreation/service.go`
  - `CreatePlan` 调用 `applyComposerContextToPlanReq`，只使用返回 command 的 `Prompt`

## 关键路径

1. 前端 Doc composer 发送 `references` 与 `command`。
2. `CreatePlanRequest` 绑定 JSON 到 `doccreation.Reference` / `CommandInvocation`。
3. `applyComposerContextToPlanReq` 过滤 doc surface 支持的 reference kinds。
4. `composerctx.Resolver` 解析 owner-scoped 资源与 skill command。
5. Doc Workbench 把 `PlanEffects` 合并回 `CreatePlanRequest`，并把 command prompt 拌进 goal。

## 已知问题

当前 type alias 让 `doccreation` 的 HTTP request 表面与共享 resolver 类型完全绑定：

- 删除测试：如果删除 alias，复杂度应只集中在 adapter 转换中；当前却直接消失，说明 alias 没有提供足够 depth。
- `composerctx.Reference` 若未来为其它 surface 增字段，Doc Workbench request 类型会无意跟着变化。
- `applyComposerContextToPlanReq` 返回 `composerctx.CommandResult`，让 service 调用点知道共享 Module 的 output 类型，而它实际只需要 prompt。

## 上下游影响

- 上游：`composerctx` Module 不变。
- 下游：HTTP request JSON 不变，前端无需调整。
- 收口后：`composerctx` 依赖集中在 `references.go` adapter 内，`dto.go` 和 `service.go` 只面对 `doccreation` 自有类型。
