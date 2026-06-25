# 现状分析

## 当前实现位置

`references.go` 当前包含：

- Doc composer Adapter：`applyComposerContextToPlanReq`、reference / command adapter 和 dropped reference 错误映射。
- Source project 校验：`validateSourceProjectIDs`、`validateSourceProjectIDsWithDB`。
- 写作范式版本读取：`validateTemplateVersion`、`findTemplateVersionWithDB`。
- Command prompt 拼接：`buildGoalWithCommandPrompt`。

前序已拆出：

- `references_diagrams.go`：DiagramSet reference 校验、读取和 usage helper。
- `references_plan_effects.go`：PlanEffects 回填 `CreatePlanRequest`。

## 调用点

`validateSourceProjectIDs` / `validateSourceProjectIDsWithDB` 当前被以下路径复用：

- `plans.go`：Create / Update Plan 的 source project 校验。
- `presets.go`：Preset 保存时校验 source project。
- `plans_generation.go`：Generate Proposal 时在事务内重新校验 source project。
- `proposals.go`：Proposal source project 解析。

这说明 source project reference 不是 composer adapter 的私有 helper，而是 Doc Creation Plan 相关路径共享的内部 Module。

## 领域约定

`CONTEXT.md` 定义 Context attachment：`@项目` 是源代码库，供 agent 取证。ADR 0015 定义 canonical `@` kind 包含 codeset，且大资源不 inline，而是作为检索工具 / 句柄供 agent 按需查询。当前代码字段仍沿用 `SourceProjectIDs` 与 `models.Project`，本轮不改命名，只移动 Implementation。

## 架构判断

按 Module / Interface / Implementation 语言看，`validateSourceProjectIDsWithDB` 的 Interface 很小，但背后隐藏了 UUID 解析、去重、Project 可见性 scope 和错误语义。删除它会让这些规则散回 Plan、Preset、Proposal generation 调用点，因此它是有 Depth 的内部 Module。拆出后能提升 Locality，并为后续单独审查 `@项目` / source project 权限语义留下清晰 Seam。

## 已有测试

- `references_test.go` 覆盖 composer `@项目` 合并和 invalid ID 错误。
- `service_generation_test.go` / `service_preview_test.go` 等覆盖 source project 在生成路径中的行为。
- 更宽 `./pkg/api/... ./pkg/agent/...` 测试可防止跨路径回归。
