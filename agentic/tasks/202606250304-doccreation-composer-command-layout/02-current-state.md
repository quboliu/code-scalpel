# 现状分析

## 当前实现位置

`references.go` 当前包含：

- Doc composer reference Adapter：`Reference`、`supportedDocComposerReferences`、`toComposerReference`。
- Doc composer command Adapter：`CommandInvocation`、`resolvedDocCommand`、`hasDocSkillCommand`、`toComposerCommandInvocation`、`toResolvedDocCommand`。
- Dropped reference error mapping：`docComposerDroppedError`。
- Command prompt 注入：`buildGoalWithCommandPrompt`。

前序已拆出：

- `references_diagrams.go`
- `references_plan_effects.go`
- `references_projects.go`
- `references_writing_paradigms.go`

## 调用点

- `dto_plan.go`：`CreatePlanRequest.Command *CommandInvocation` 是 JSON 输入契约。
- `references.go`：`applyComposerContextToPlanReq` 把 command 传给 `composerctx.Resolver`，并接收 `resolvedDocCommand`。
- `plans.go`：`CreatePlan` 对非空 command prompt 调用 `buildGoalWithCommandPrompt`。
- `references_test.go`：覆盖 command prompt resolution、adapter payload 保持、空 prompt 原样返回和非空 prompt 注入。

## 领域约定

ADR 0015 定义 `/` command 的执行语义为 arm-the-turn：

- 领域命令不立即发送。
- 用户照常输入正文和结构化 `@` 槽。
- Enter 后后端把 skill prompt 拌进本轮普通 agent 对话。
- freeform 引擎只认 `goal`，因此 doccreation 当前通过 `buildGoalWithCommandPrompt` 把 command prompt 注入 goal。

## 架构判断

按 Module / Interface / Implementation 语言看，composer command Module 的 Interface 很小：`CommandInvocation` 结构、command adapter、`buildGoalWithCommandPrompt(goal, prompt)`。Implementation 隐藏了 nil/empty 处理、与 `composerctx` command payload 的转换、以及 prompt 注入格式。删除它会让这些规则散回 `CreatePlan` 和 reference adapter，因此它有一定 Depth。拆出后可提升 Locality，并让 `references.go` 更专注于 reference Adapter。

## 已有测试

- `TestApplyComposerContextToPlanReq_CommandPrompt`
- `TestDocComposerContextAdaptersPreservePayload`
- `TestBuildGoalWithCommandPrompt`
- 更宽 `./pkg/api/... ./pkg/agent/...` 测试可防止 DTO 与 Plan 创建路径回归。
