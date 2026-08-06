# 设计：code-agent 自由提问（Ask 表面）跨轮记忆

task: 202606030517-cody-conversation-memory（Step Ask）

## 背景

Ask 表面（code-agent「自由提问」）当前单轮：`engine.go RunAskWithContext` 已设
`options["surface"]="ask"` / `entity_id`=projectID / `user_id`，但**故意没设
conversation_id**（早前去掉了 "ask" sentinel，避免一个 project 的所有 ask 塌缩成一条线程），
所以统一循环的 `beginConversationMemory` 因无 conversation_id 而 gate-off → 单轮。

统一记忆机制（`beginConversationMemory` / `persistMessage`）surface 无关，只要给真 UUID
conversation_id 就生效。两种 conversation_id 来源模式：Cody = 服务端 mint（advisor.go）；
**Draw = 前端 `crypto.randomUUID()` 客户端 mint**。本步 Ask 采用 Draw 模式（更简单）。

## 方案

仿 Draw 的客户端 mint 模式，全链路加法、向后兼容：

### 前端（`codesets/[id]/agent/page.tsx` + `lib/api.ts`）

- 新增模块级 `makeConversationId()`（与 Draw `chat-history.ts` 同实现：优先
  `crypto.randomUUID()`，老环境回落手写 v4）。**本地定义**，不从 Draw 域目录 import，
  保持 Ask 链自包含。
- 组件新增 `askConversationId: string | null` state。`handleAsk` 懒 mint：首次提问生成真
  UUID 并 `setAskConversationId` 持有；同一会话后续多轮复用该 id。
- 新增「＋ 新会话」按钮（仅当已有 conversationId 时显示），点击 `setAskConversationId(null)`，
  下次提问换新 UUID（开启全新记忆线程）。
- `api.agent.ask` 增加可选 `conversationId`，仅当存在时写入请求体 `conversation_id`。

### 后端（`pkg/api/agent/handler.go` + `pkg/agent/engine.go`）

- `askRequest` DTO 增加 `ConversationID string json:"conversation_id,omitempty"`。
- `Handler.Ask`：`strings.TrimSpace` + `uuid.Parse`，仅当解析成功才得到真 UUID，否则
  `uuid.Nil`（缺省 / 非法 → 单轮）。
- `RunAskWithContext` 签名增加 `conversationID uuid.UUID` 参数（仿 `RunQA` 的精确先例），
  仅当 `conversationID != uuid.Nil` 才设 `options["conversation_id"]`。`RunAsk` shim
  以 `uuid.Nil` 委托（保持单轮语义）。

## 零降级 / 无回归

- 不传 conversation_id（老前端、orchestrator.go 的 `RunAsk`）→ `uuid.Nil` → 不设
  `options["conversation_id"]` → 循环 gate-off → **仍单轮**。
- Ask 的 skill-card 单发路（`RunSkill` / `runSkillMutation`）不经过本链，未受影响。
- 唯一公开签名变更是 `RunAskWithContext`（无测试外调用者，已全量改完）。

## 验证

- `go build ./...` / `go vet ./pkg/agent/... ./pkg/api/agent/...` / `go test`（含新增
  `ask_conversation_memory_test.go` 两例：真 UUID 写 conversation_id、uuid.Nil 不写）。
- 前端 `npm ci`（非 symlink）+ `npx tsc --noEmit`。
