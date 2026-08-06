# 02 现状分析

## 文档信息

- Task ID: 202606040407-drop-advisor-conversations-table
- 日期: 2026-06-04

## 旧表当前的四类触点（`pkg/agent/advisor.go`）

| # | 位置 | 类型 | 说明 |
| --- | --- | --- | --- |
| 1 | `Chat` L57-65 | 读（存在性检查） | `a.db.First(&AdvisorConversation)` 检查传入 convID 是否存在 |
| 2 | `Chat` L66-75 | 写（**ID 生成器**） | `a.db.Create(&AdvisorConversation)` 新建头并由 gorm 生成 convID。**这不是单纯 dual-write，是新会话 ID 的来源** |
| 3 | `Chat` L91-96 | 写（统一 store） | `UpsertConversationHead` 已在统一 store 建/更新头（新读源） |
| 4 | `Chat` L97-98 | 写（dual-write） | `Update last_message_at` 到旧表 |
| 5 | `ListConversations` L177-182 | 读（fallback） | 统一 store 失败时降级读旧表 |
| 6 | `GetConversation` L204-210 | 读（fallback） | 统一头无结果时降级读旧表头 |
| 7 | `DeleteConversation` L238 | 写（dual-delete） | 删旧表头副本 |

读源已经是统一 store（L166-172 / L198-203），旧表只是 ID 生成器 + 安全网。

## bootstrap 触点（`internal/bootstrap/backfill_advisor_to_unified.go`）

| 位置 | 说明 | drop 后风险 |
| --- | --- | --- |
| `BackfillAdvisorToUnified` L34-37 | **无条件**查 `advisor_conversations` 选候选 | 表消失 → 启动报错 |
| `BackfillCodyConversationTitles` L69-76 | `UPDATE ... FROM advisor_conversations` | 表消失 → 启动报错 |
| `DropAdvisorMessagesTable` L93-99 | 已落地的 drop 参考模式（幂等 IF EXISTS） | — |

> 对比：advisor_messages 的查询（L103）只在「有候选」时触发，backfill 完成后候选为空即天然 no-op，所以 drop advisor_messages 不需守卫。但 advisor_conversations 的候选查询是**无条件**的，因此 **必须显式加 `HasTable` 守卫**。这是 subagent 初版方案漏掉的关键点。

## AutoMigrate（`cmd/server/main.go`）

- L138 `&models.AdvisorConversation{}` 仍在注册（每次启动维护该表）。
- bootstrap 调用顺序（L195-207）：BackfillAdvisorToUnified → BackfillCodyConversationTitles → DropAdvisorMessagesTable。新 drop 须接在其后。

## struct / 其它引用

- `internal/models/advisor.go` L9-23：`AdvisorConversation` model + `TableName()`。保留作 DTO。
- `internal/models/advisor.go` L29：`AdvisorMessage.Conversation AdvisorConversation` 内嵌关系带 gorm FK tag——两表均不 AutoMigrate，tag 已 inert，无影响。
- 全仓 grep 确认：除上述文件，无其它 .go 读写 advisor_conversations。无 `*_test.go` 引用 `AdvisorConversation`（旧头路径当前无单测覆盖）。

## 真实 DB coverage 校验（安全闸门，只读，2026-06-04）

在 live `codescalpel-postgres` 执行：

| 指标 | 结果 |
| --- | --- |
| advisor_conversations 总数 | 12 |
| conversations(surface=cody) 总数 | 12 |
| 旧表头不在 conversations(任何 surface)[丢失风险] | **0** |
| 旧表头不在 conversations(surface=cody)[覆盖缺口] | **0** |
| 旧表头标题非空但统一头标题空[标题缺口] | **0** |
| cody 头 last_message_at 非空 | 12/12 |
| 旧表 vs 统一头 last_message_at 差 >2s | 3（统一头更新鲜，见下） |

**结论：统一 store 已对等覆盖全部旧头，drop 数据安全。**

`last_message_at` 维护：统一头由 `UpsertConversationHead`（Chat 入口，conversation_store.go L104）+ `AppendMessage`（每条消息持久化，L191）双重 bump，比旧表只在 Chat 入口更新更新鲜——3 条差异正是 assistant turn 完成时统一头被再次 bump。删 dual-write 对列表排序零损失。
