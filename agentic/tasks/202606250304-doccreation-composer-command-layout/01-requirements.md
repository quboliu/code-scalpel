# 需求分析

## 背景

`pkg/api/doccreation/references.go` 经过前序切片后，已拆出 DiagramSet reference、PlanEffects、source project reference 与 writing paradigm reference 查询。当前文件主要承载 Doc composer Adapter，但仍包含 `/` command 负载、command adapter 与 command prompt 注入 helper。`buildGoalWithCommandPrompt` 被 Plan 创建路径使用，且与 ADR 0015 的 arm-the-turn 语义绑定，不属于 reference 水合本身。

## 目标

- 新增 `pkg/api/doccreation/references_commands.go`。
- 将 composer command 相关类型与 helper 移入新文件：
  - `CommandInvocation`
  - `resolvedDocCommand`
  - `hasDocSkillCommand`
  - `toComposerCommandInvocation`
  - `toResolvedDocCommand`
  - `buildGoalWithCommandPrompt`
- 保持 JSON 契约、nil/empty prompt 行为、prompt 注入文本与 command adapter 行为完全不变。
- 让 `references.go` 只保留 Doc composer reference Adapter 与 dropped reference error mapping。

## 非目标

- 不修改 `composerctx` 的 command resolution。
- 不修改 `CreatePlan` 的执行顺序。
- 不修改 prompt 文案。
- 不重命名 JSON 字段 `command`、`skill_slug`、`builtin`。
- 不改前端 composer 或 slash command UX。
- 不处理依赖安全告警。

## 用户故事

作为维护 Doc Workbench composer 的工程师，我希望 `/` command 的负载转换与 prompt 注入规则集中在一个内部 Module 中，这样后续调整 arm-the-turn 行为时，不需要混在 reference 水合文件里查找。

## 输入与输出

- 输入：`references.go` 中的 command 类型、adapter 与 prompt helper。
- 输出：新增 `references_commands.go` 承载 composer command Implementation。

## 影响范围

- `pkg/api/doccreation/references.go`
- `pkg/api/doccreation/references_commands.go`
- 本任务目录文档

## 约束

- 必须先完成需求、现状和设计文档，再改代码。
- 只移动 Implementation，不改变行为。
- 必须通过 `doccreation` 包测试、更宽 API / agent 测试、server 构建和 diff 检查。

## 风险

- 移动 `CommandInvocation` 后 DTO 编译失败。
- 误改 `buildGoalWithCommandPrompt` 的空 prompt 原样返回行为。
- 误改 command prompt 注入文案，影响 agent goal。
- 误改 nil command adapter 行为。

## 验收

- command 类型与 helper 位于 `references_commands.go`。
- `references.go` 不再包含 command prompt 注入 Implementation。
- 现有 command 相关测试通过。
- 所有现有测试与构建通过。
