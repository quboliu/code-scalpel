# 03 方案设计

## 文档信息

- Task ID: 202606040407-drop-advisor-conversations-table
- 任务级别: P
- 日期: 2026-06-04

## 候选方案对比

| 方案 | 描述 | 取舍 |
| --- | --- | --- |
| A. 一次性彻底 drop（选定） | 撤掉全部 dual-write/fallback + drop 表，套 advisor_messages drop 模式 | coverage 已 0 缺口，统一 store 为唯一头存储；strangler 最后一步本就该一次到位 |
| B. 仅删 dual-write 保留表 | 留空表不写 | 留死表，没完成收口，违背任务目标 |
| C. 渐进再分两步 | 先删 fallback 再下轮 drop | coverage 已校验，无需再拖一轮，徒增复杂度 |

选 **A**。

## 最终方案：6 处变更

### 变更 1 — `advisor.go` Chat：ID 生成与存在性检查改走统一 store

- 存在性检查（L57-65）：`a.db.First(&AdvisorConversation)` → `store.GetOwnedConversation(convID, userID)`；命中则复用，否则起新会话（保留「id 失效不硬错」语义）。
- 新会话（L66-75）：去掉 `a.db.Create`，改 `convID = uuid.New()`；头由其后的 `UpsertConversationHead`（L91-96）创建（已存在，无需新增）。
- 去掉 dual-write Update（L97-98）。
- store 为 nil 时（legacy 单轮模式）：仍 `uuid.New()` 起会话，仅不持久化头（与 GetConversation 在 store==nil 时返回空历史的既有降级一致）。

### 变更 2 — `advisor.go` ListConversations：删 fallback

- 删 L177-182 旧表降级。store==nil → 返回空列表（无统一 store 即无可列源，与既有降级一致）。

### 变更 3 — `advisor.go` GetConversation：删头 fallback

- 删 L204-210 旧表头 fallback。统一头命中即用，否则直接 404。

### 变更 4 — `advisor.go` DeleteConversation：删 dual-delete

- 删 L238 旧表 Delete。affected 仅取统一 store 删除数。

### 变更 5 — `backfill_advisor_to_unified.go`

- 新增 `DropAdvisorConversationsTable(db)`：幂等 `DROP TABLE IF EXISTS advisor_conversations`，注释标注 coverage 已校验 + struct 保留作 DTO，套 `DropAdvisorMessagesTable` 模式。
- `BackfillAdvisorToUnified` 与 `BackfillCodyConversationTitles` 开头加 `if !db.Migrator().HasTable("advisor_conversations") { return nil }` 守卫——drop 后无条件查旧表不再报错。

### 变更 6 — `cmd/server/main.go`

- AutoMigrate 移除 L138 `&models.AdvisorConversation{}`，替为注释（保留 struct 作 DTO，ADR 0016 Step 8）。
- 在 `DropAdvisorMessagesTable` 调用后（L207 后）新增 `bootstrap.DropAdvisorConversationsTable(db)`，非致命（Warn）。

## 接口/数据结构变更

- 对外接口：无（DTO 不变，响应 JSON 字节兼容）。
- 数据：DROP TABLE advisor_conversations。统一 store schema 不变。

## 测试设计（seam 测试）

新增 `pkg/agent/advisor_head_drop_test.go`：在仅有统一 store、**无 advisor_conversations 表**的内存/临时 DB 上，验证：

- Chat 新建会话返回非空 convID 且统一头被创建（无 panic / 无旧表依赖）。
- ListConversations / GetConversation 从统一 store 正常返回。
- DeleteConversation 删统一头后 GetConversation 返回 not found。

bootstrap 侧：验证 `BackfillAdvisorToUnified` / `BackfillCodyConversationTitles` 在无旧表时返回 nil 不报错。

## 兼容性

- 前端 0 改动（DTO 不变）。
- 历史 12 会话已在统一 store，drop 后照常可读。

## 回滚

见 05 高风险附加要求。核心：DROP 不可逆，但回滚靠「重建表 + 从统一 store 反向 backfill」或直接 revert 代码（表会被 AutoMigrate 重新空建，旧数据不恢复但统一 store 仍是唯一真源，功能不受损）。

## 验证方案

- 单测：go test ./pkg/agent ./internal/bootstrap。
- build：docker compose build server。
- live：部署 server，DB `\dt` 确认表消失；真实登录态走 Cody 新建/列表/详情/删除；重启两次确认无报错、表不重建。
