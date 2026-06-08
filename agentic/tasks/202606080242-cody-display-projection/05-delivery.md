# 05 交付总结：Cody Display Projection 收敛

本任务已完成代码与验证，准备提交闭环。

## 变更内容

- `ConversationStore` 删除 Cody 专用的 `LoadDisplayMessages`。
- `ConversationStore` 新增 surface-neutral `LoadMessageRows`，负责按 `leaf_id` / `parent_id` 读取 raw unified `models.Message` 链。
- `LoadHistory` 改为复用 `LoadMessageRows`，继续保留全轨迹 replay 语义。
- 新增 `pkg/agent/cody_display.go`：
  - `LoadCodyDisplayMessages`
  - `ProjectCodyDisplayMessages`
  - Composer composed query 的 display text / metadata projection helper。
- `AdvisorEngine.GetConversation` 改为通过 Cody display Adapter 读取历史消息。
- display projection 测试迁移到 `pkg/agent/cody_display_test.go`。
- `references.go` 回到 Composer context 注入职责，不再包含 UI display 反投影。

## 架构结论

本轮把「原始会话存储」与「Cody 用户可见聊天气泡」拆开了。`ConversationStore` 现在是全表面统一 Message 真源；Cody display Adapter 才知道 `AdvisorMessage`、assistant bubble 折叠、tool_result 隐藏、Composer `@` metadata chips 这些 Cody 展示规则。

这符合 ADR 0016 的 `Conversation` / `Message` 语义：Message 保留全轨迹，surface display 是独立 Projection。

## 验证结论

- `go test ./pkg/agent ./pkg/api/advisor`：通过。
- `git diff --check`：通过。
- 搜索确认：`LoadDisplayMessages` 已删除，`ConversationStore` 不再依赖 `AdvisorMessage`。

## 后续建议

下一片可继续看 Agent trajectory projection：Doc / QA / Draw 对 agent tool trajectory、面板、消息展示仍有各自 Adapter，适合在不改存储真源的前提下继续收敛 display projection。
