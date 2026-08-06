# 01 需求分析：Cody Display Projection 收敛

## 背景

本任务延续 `$improve-codebase-architecture` 的 2.0 架构深化线。ADR 0016 已把 `Conversation` / `Message` 定为统一 Agent Harness 的全轨迹真源，`AdvisorMessage` 是 Cody 历史接口的展示 DTO。当前 `ConversationStore.LoadDisplayMessages` 直接返回 `models.AdvisorMessage`，并在 store 内解析 Composer composed query 生成显示 metadata，导致持久化 Store 混入 Cody display Adapter。

上一阶段已收敛 Composer Context Resolution、Result Projection、前端 Candidate Catalog 与 Reference Presentation Catalog。本轮继续把 Cody 历史展示 Projection 从统一 Store 中拆出，让 Store 回到会话持久化与 message tree 读取职责。

## 目标

- 新增 Cody Display Projection Module，负责把统一 `models.Message` 链投影成 `models.AdvisorMessage`。
- `ConversationStore` 不再直接返回 Cody / Advisor display DTO。
- Composer composed query 的 display text + metadata 解析归到 Cody display Adapter，而不是 `references.go`。
- 保持 `/advisor/conversations/:id` 响应 JSON 形状与现有行为不变。
- 增加 / 迁移单测，覆盖 assistant bubble 折叠、tool_result 跳过、Composer 引用 metadata 解析。

## 非目标

- 不改数据库 schema。
- 不改 HTTP API 响应结构。
- 不改前端 Cody store 或消息组件。
- 不改 Agent Loop 写入全轨迹消息的逻辑。
- 不处理 Draw / QA / Doc 的 trajectory display projection；本轮只处理 Cody 历史展示。

## 用户故事

- 作为维护者，我希望 `ConversationStore` 只处理统一 Conversation / Message 持久化，不需要知道 Cody 的 `AdvisorMessage` 展示形状。
- 作为维护者，我希望 Cody 历史展示规则有独立测试面，后续改 assistant 折叠或 metadata 展示不影响 store。
- 作为使用者，我希望重新打开 Cody 会话时，历史消息仍只显示用户原问题和最终 assistant 回复，不暴露 tool_result 或注入的 `@` 正文。

## 输入输出

- 输入：`conversation_store.go`、`advisor.go`、`references.go`、现有 conversation / reference 单测、ADR 0016。
- 输出：Cody display projection Module、瘦身后的 ConversationStore、更新后的 AdvisorEngine 读路径、验证与交付文档。

## 影响范围

- `pkg/agent/conversation_store.go`
- `pkg/agent/advisor.go`
- `pkg/agent/references.go`
- `pkg/agent/cody_display.go`
- `pkg/agent/conversation_store_test.go`
- `pkg/agent/references_test.go`
- `pkg/agent/cody_display_test.go`

## 约束

- `LoadHistory` 必须继续保留全轨迹、恢复 tool_result carrier 为 `RoleTool`，不可切散 tool_use / tool_result。
- Cody display projection 必须保持现有 parity：
  - 跳过 tool messages / tool_result carriers。
  - 跳过纯 tool_use assistant turn。
  - 连续 assistant bubble 保留最后一个最终回答。
  - user composed query 展示为原用户问题，metadata 保留 `references` / `command` 摘要。
- unknown / empty conversation 的 display load 行为保持为空切片而非 error。

## 风险

- tree walk 顺序如果变更，assistant 折叠可能错误地保留中间 narration。
- composed query marker 解析移动后，metadata JSON 可能漂移。
- 如果 Store raw message 链读取语义不清楚，未来其他 surface 可能误用 Cody display projection。

## 验收标准

- `ConversationStore` 不再暴露 `LoadDisplayMessages`。
- Cody display projection 有独立测试覆盖。
- AdvisorEngine `GetConversation` 通过 Cody display projection 读取 messages。
- `go test ./pkg/agent` 通过。
- `git diff --check` 通过。
