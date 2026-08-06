# 02 现状分析：Cody Display Projection 收敛

## 当前实现位置

- `pkg/agent/conversation_store.go`
  - 管理统一 `Conversation` / `Message`。
  - `LoadHistory` 读取全轨迹给 LLM replay。
  - `LoadDisplayMessages` 读取同一 tree，并直接返回 `models.AdvisorMessage`。
- `pkg/agent/references.go`
  - `composeAskQuery` 负责把 Composer `@` / `/` 注入 user query。
  - 同文件还包含 `displayTextAndMetadataFromComposedQuery` 与 display metadata 结构。
- `pkg/agent/advisor.go`
  - `GetConversation` 读取 unified head 后调用 `store.LoadDisplayMessages(convID)`。
- `internal/models/advisor.go`
  - `AdvisorMessage` 当前仍保留作 Cody 展示 DTO。

## 关键路径

1. Cody 发送消息，Agent Loop 把 hydrated user query 和 assistant/tool trajectory 写入 unified `conversation_messages`。
2. 前端重新打开 Cody 会话。
3. `/advisor/conversations/:id` 调 `AdvisorEngine.GetConversation`。
4. 当前实现通过 `ConversationStore.LoadDisplayMessages` 把全轨迹消息投影成 `AdvisorMessage`。

## 已知问题

- `ConversationStore` 的 Interface 包含 `LoadDisplayMessages`，返回 `models.AdvisorMessage`，让通用 Store 依赖 Cody legacy DTO。
- `LoadDisplayMessages` 同时承担：
  - message tree walk。
  - content JSON unmarshal。
  - tool_result / pure tool_use 过滤。
  - assistant bubble 折叠。
  - composed query display metadata projection。
- `references.go` 同时承担“注入给 LLM 的 query 组装”和“从注入 query 反投影 UI metadata”，职责方向相反。
- 相关测试分散在 `conversation_store_test.go` 与 `references_test.go`，没有单独的 Cody display projection 测试面。

## 删除测试

若删除 Cody display projection 逻辑：

- `ConversationStore` 会变回纯持久化，但 assistant 折叠、tool_result 跳过、metadata 解析会重新散落到 `AdvisorEngine` 或 API handler。
- 这些规则显然属于 Cody display Adapter，独立 Module 有实际 depth。

## 上下游影响

- 上游：Agent Loop 写入统一 `models.Message`，本轮不改。
- 下游：Advisor API 仍返回 `AdvisorMessage` JSON，前端不感知。
- Store：应提供统一 message rows 读取，供 LLM history 与 display projection 共用 tree walk。

## 结论

适合新增 `cody_display.go`，让 `ConversationStore` 只提供 message row loading / LLM history loading。Cody display Adapter 负责从 raw rows 投影成 `AdvisorMessage`。
