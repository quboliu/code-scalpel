# 02 现状分析

## 文档信息

- Task ID: 202606080157-composer-result-projection
- 需求标题: Composer Result Projection Module
- 日期: 2026-06-08
- 负责人: Codex

## 1. 当前实现位置

- `pkg/composerctx/types.go`: 定义 `Result`、`InlineBlock`、`HandleReference`、`PlanEffects`、`CommandResult`。
- `pkg/agent/references.go`: 负责 Cody/code-agent 的 `composeAskQuery`、引用文本渲染、display metadata 反投影。
- `pkg/api/drawchat/references.go`: 负责 Draw 的引用文本渲染、resolve_reference inspector event、命令 skill prompt 读取。
- `pkg/api/doccreation/references.go`: 负责 Doc Workbench 的 supported refs 过滤、PlanEffects merge、命令 prompt 返回。
- `pkg/api/drawchat/service_unified.go`: `buildDrawSystemPrompt` 调 `loadCommandSkillPrompt` 注入 `/` 命令。

## 2. 关键路径

1. 前端 Composer 发送 structured `references` 与 `command`。
2. 后端调用 `composerctx.NewResolver(db).Resolve(userID, refs, command)`。
3. `Result` 被 surface Adapter 消费：
   - Agent: render reference context，包进 `【本轮引用的资源（@）】`。
   - Draw: render reference context，另发 inspector event。
   - Doc: merge `PlanEffects`，返回 `CommandResult` 给 goal builder。

## 3. 重复 Implementation

- `pkg/agent/references.go` 与 `pkg/api/drawchat/references.go` 均实现：
  - reference render key。
  - handle / block 按 `InputID` 或 `ID` 分组。
  - 按原始 refs 顺序渲染。
  - 处理 InputID 为空的 fallback。
  - handle 文案。
  - inline block 文案。
  - empty / truncated / omitted 处理。
- Draw 仍有 `loadCommandSkillPrompt`，与 `composerctx.resolveCommand` 查询逻辑重复。

## 4. 已知问题

- **Shallow Adapter**: surface Adapter 暴露了太多 `Result` 内部结构知识。
- **Locality 不足**: 预算截断、空正文、handle 文案等规则不在 `composerctx` 中。
- **Leverage 未完全释放**: 新增 `@` kind 后仍可能需要同步多个文本渲染 helper。

## 5. 影响上下游

- 上游: `composerctx.Resolve` 输出结构。
- 下游: Cody/code-agent query、Draw prompt、Doc Plan、Cody display metadata。

## 6. 现状结论

本候选符合 deepening 条件。Deletion test：如果删除 Agent 或 Draw 的渲染 helper，复杂度不会消失，而是必须在另一个 surface 重新出现。应把通用投影规则移到 `composerctx`，让 Adapter 只处理事件、错误映射和领域字段合并。
