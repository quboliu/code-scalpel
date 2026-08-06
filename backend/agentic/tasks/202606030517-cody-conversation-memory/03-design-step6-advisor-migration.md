# 03 方案设计 — Step 6：AdvisorMessage 渐进收口到统一 store

task: 202606030517-cody-conversation-memory

决策依据 = ADR 0016 §一/二/五（统一会话存储为单一真相）+ 本任务用户决策「**渐进收口,不删表**」。本文只给实施级方案与冻结契约。

---

## 一、现状与根因（parity 摸查结论）

- Cody（advisor）当前**双写**：每条消息同时写旧 `advisor_messages`（`advisor.go` Chat/saveResultOnCompletion）与新统一 `conversation_messages`（loop `persistMessage`）。
- 但用户翻看历史的 API（`GET /advisor/conversations/:id` → `AdvisorEngine.GetConversation`）**仍只读旧表**。
- **身份 1:1 已成立**：`advisor.go:95` 把 `convID`（== `AdvisorConversation.ID`）作为 `conversation_id` 传给 loop，loop `GetOrCreateConversationByID(convID,...)` 用同一 id 建统一 `Conversation`。故统一 `Conversation.ID == AdvisorConversation.ID`。
- **最终答案逐字相等**：loop.go:666-667 在最终 assistant turn `persistMessage(RoleAssistant, result.Content)`，而 `ExtractText(result.Content)` 正是 `SetSuccess` 写进 `session.Result`、旧 `saveResultOnCompletion` 写进 AdvisorMessage 的同一份文本 → 停双写零丢失。

---

## 二、目标（no-downgrade）

1. 用户侧历史读取从统一 store 取（单一真相），展示形状与旧表**逐字等价**。
2. 历史数据（双写之前的旧对话）回填到统一 store，使旧对话也能从统一 store 读出。
3. 停掉 AdvisorMessage 双写，改单写（统一 store 由 loop 写）。
4. **不 drop `advisor_messages` 表**（用户决策）：旧表休眠保留作回退安全网。

---

## 三、冻结契约：API JSON 形状不变

`GET /advisor/conversations/:id` 返回 `{conversation, messages:[]}`，其中每条 message 必须保持前端 `AdvisorMessage` 形状逐字段：
`{ id, conversation_id, role, content, metadata, created_at }`（见 `web/app/src/lib/api.ts:3748`）。
读适配器合成同形状对象（复用 `models.AdvisorMessage` struct 直接序列化即可），前端零改动。

---

## 四、实施切片（分两次部署，strangler 顺序：先证新读、再停旧写）

### 6a — 读路切到统一 store（unified-first + 旧表 fallback）【commit 1，先部署+验证】
- `ConversationStore` 新增 `LoadDisplayMessages(convID) ([]models.AdvisorMessage, error)`：
  - 沿 leaf→root 走树（同 LoadHistory），带 `CreatedAt`；反转为时序。
  - 每条 unified `Message` 合成一条 `AdvisorMessage`：`ID/ConversationID/CreatedAt` 取自 unified row；`Role` 取 row.Role；`Content = ExtractText(blocks)`。
  - **跳过** RoleTool 消息与 ExtractText 为空的 assistant（纯 tool_use turn）——旧表本就不展示工具结果气泡，保持等价。
- `AdvisorEngine.GetConversation`：先校验 `AdvisorConversation` 归属（owner 安全不变），再 unified-first 读 `LoadDisplayMessages`；**为空则 fallback 旧 AdvisorMessage**（覆盖尚未回填的历史，保证零降级）。
- 写路不动（双写仍在）→ 本步纯加法、可秒回滚（fallback 永在）。

### 6b — 历史回填（idempotent bootstrap 迁移）【commit 1，随 6a 部署，server 启动时跑】
- `internal/bootstrap/backfill_advisor_to_unified.go`：`BackfillAdvisorToUnified(db)`。
- 仅回填「统一 store 中无消息」的 AdvisorConversation（双写之后的对话已有 unified 消息，跳过）：
  - 找出 `advisor_conversations` 中 id 不在 `conversations`（有 leaf_id）里的对话。
  - 为其建 `Conversation`（**同 id** + surface=`cody`/`global`、user_id、title、时间戳）。
  - 按 `created_at ASC` 遍历该会话的 `advisor_messages`，逐条 `Message`：parent 串成链，content 包成单个 `{type:"text",text:...}` block（跳过空 assistant 占位），最后置 conversation.leaf_id。
- 幂等：再次启动时这些对话已有 unified 消息 → 全跳过。挂载在 AutoMigrate 之后。

### 6c — 停双写改单写【commit 2，6a 验证通过后再部署】
- `advisor.go` Chat()：删 userMsg / assistantMsg 两处 `AdvisorMessage.Create`；保留 `AdvisorConversation` 的建/取与 `last_message_at` 更新（会话头仍用旧表，未迁移会话列表读取，超范围）。
- `saveResultOnCompletion`：不再 `Update` AdvisorMessage content（最终答案已由 loop 写进统一 store）；保留对 `AdvisorConversation.last_message_at` 的更新。
- 风险点已证：最终答案逐字相等（见 §一）。

> 说明：本轮**只迁移消息读写**，`AdvisorConversation`（会话头/列表 `ListConversations`）暂留旧表，属下一步收口，不在本切片，避免一次动太多。

---

## 五、兼容性 / 回滚

- 6a：加法 + fallback，回滚 = 还原 GetConversation 读旧表。
- 6b：加法（只新增 unified 行），回滚 = 删回填行（unified Conversation/Message）。不动旧表。
- 6c：回滚 = 恢复双写代码。旧表数据仍在（不 drop），回滚后旧表继续可读。

## 六、验证方案

- worktree 外（主控）：`go build/vet/test ./pkg/agent/... ./pkg/api/advisor/...`。
- 部署 6a+6b → live：用真实 token 取一个已有 Cody 对话历史，对比迁移前后 `messages` 内容逐条等价（user 文本 + assistant 最终答案一致、条数一致）；回填后旧对话也能读出。
- 部署 6c → live：发一轮新 Cody 对话 → 重新 `GET conversation` → 历史完整（user + assistant 最终答案在），证单写无丢失；旧表不再新增行（双写已停）。
