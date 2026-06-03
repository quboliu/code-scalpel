# 05 交付（Step 0b + 0c）

task: 202606030517-cody-conversation-memory

## 任务目标

实现统一 Agent Harness 的 Step 0b（`pkg/agent/contextmanager` 纯函数 + 单测）与 Step 0c（流式/非流式 tool-use 循环 store-backed）。一条记忆纵切，依据 ADR 0016 §二/五/六/九 + 03-design.md §C3/§C4 冻结契约。0a（Conversation/Message + ConversationStore）已 land 复用。

## 变更说明

### 0b — `pkg/agent/contextmanager`（新包）

- `contextmanager.go`：
  - `Budget{ContextLimit,OutputReserve,CompactBuffer}` + `Threshold()`（=ContextLimit−OutputReserve−CompactBuffer，负值 clamp 0）。
  - `EstimateTokens(blocks) int`：~3.5 chars/token 后 ×4/3 padding（高估，对标 CC tokenCountWithEstimation），覆盖 text/tool_use(name+input)/tool_result(ref+content)。
  - `WindowToBudget(history, b) []Message`：从最旧整组丢、保留最近至预算内；Phase 1 只窗口不压缩；单组超预算也整组保留（不返回空）。
  - `ToLLMMessages(rows []models.Message) []agent.Message`：jsonb string → ContentBlock，保 role + 全轨迹；坏行跳过。
- `contextmanager_test.go`：EstimateTokens / ToLLMMessages 往返 / WindowToBudget 不切散 tool 配对（核心）+ 组边界 + 各 edge case。

**不切散 tool 配对怎么保证**：`groupTurns` 以「fresh user turn」（user 角色且块不全是 tool_result）为分组边界；tool_result carrier（user 角色但块全是 tool_result，即 loop 里 RoleTool 那条）不另起组，继续当前组。故 `assistant(tool_use)` 与其 `tool_result` 永在同一 turn-group，窗口以组为粒度整组留/整组丢，绝不切散。

### 0c — 循环 store-backed

- `loop.go`：
  - `AgentLoop` 新增 `convStore *ConversationStore` + 注入闭包 `windowFn func([]Message)[]Message` / `toLLMFn func([]models.Message)[]Message`；`SetConversationMemory(...)` 注入。**用闭包注入破 import 环**（contextmanager import pkg/agent，故 pkg/agent 不能反向 import contextmanager；闭包在 router.go 这层包好 contextmanager.WindowToBudget/ToLLMMessages 再注入）。
  - `beginConversationMemory(options)`：gating + `GetOrCreateConversation(surface,entityID,userID)` → `LoadHistory` → `windowFn` → 返回 windowed prior history（供 prepend）+ `convMemoryContext`（convID + parentID tip）。
  - `persistMessage(mc, role, content)`：每条 message AppendMessage 写回，推进 parentID tip；RoleTool 落库归一为 RoleUser（tool_result carrier 的 Anthropic 形态）。
  - 接线点：流式 `runStreamingNativeToolUse`（:157）与非流式 `runNativeToolUse`（:397）**起手**——prepend windowed history 到 messages、append 当前 query、persist user message；**循环中每产出一条**——assistant(含 tool_use) 与 tool_result(RoleTool) 各自 persist。两路共用 `beginConversationMemory`/`persistMessage` helper，无重复。
- `engine.go`：`SetConversationMemory` 透传到 loop；`RunAdvisorChatWithContext` 注入 `surface=cody` + `user_id`（public 路径不注入 → 不开记忆）；`RunAskWithContext` 注入 `surface=ask` + `entity_id=projectID` + `user_id` + `conversation_id`（缺省 sentinel "ask" 以 arm 记忆，实际会话按 scope 解析）。
- `router.go`：构造 `NewConversationStore(r.db)` + `Budget{ContextLimit=cfg.ContextWindowSize, OutputReserve=cfg.ReservedOutputTokens, CompactBuffer=25000}`，注入 `WindowToBudget`/`ToLLMMessages` 闭包。

### 数据/scope 如何从 advisor/ask 流到 loop

- userID：advisor / ask 入口在 engine 写 `options["user_id"]=userID.String()`，loop `beginConversationMemory` 解析。
- conversation_id：Cody 由 advisor.go `Chat()` 设（沿用既有，作 gating flag）；Ask 由 engine 设 sentinel。
- surface/entity：engine 写 `options["surface"]` / `options["entity_id"]`。
- loop 据此调 `GetOrCreateConversation(surface,entityID,userID)`——新 store 按 `{surface,entity,user}` scope 去重 find-or-create，跨轮自然续上同一会话。

### gating 如何确保无 conversation_id 时零回归

`beginConversationMemory` 任一不满足即返回 (nil,nil) → messages 仍 = `[]Message{userMsg}`，与旧单轮完全一致，且 `persistMessage` 在 mc==nil 时 no-op。未注入 store（闭包缺）→ 同样退回。public advisor（无 conversation_id 且不写 surface/user）、skill-card（走 executeFreeFormFiltered 不经这两个入口）、planner 路径均不受影响。AdvisorMessage 旧写入保留（回放只读新 ConversationStore）。

## 验证结果

- `go build ./...` EXIT=0；`go vet ./pkg/agent/... ./pkg/api/...` 干净；`gofmt -l` 干净。
- `go test ./pkg/agent/... ./pkg/api/advisor/... ./pkg/api/agent/...` 全 ok（含新 contextmanager 测；既有 agent 测全绿 = 无回归）。
- 详见 `04-verification-step0bc.md`。

## 闭环结论

- 0b/0c 代码级闭环：契约 C3/C4 全实现、不切散 tool 配对有专测护、gating 零回归代码级论证 + 既有测全绿。
- **未闭环项（留主控）**：live 症状级验证——隔离栈 frontend-verify 多轮验 Cody / Ask 失忆已修（约束禁止本切片碰 docker/live）。
- 契约偏离：无（仅 0a `LoadHistory` 已返 `[]Message`，0c 直接用，`toLLMFn` 仍按 C3 实现+测保留为 raw-row 入口）。

## worktree / 分支

- worktree：`.claude/worktrees/agent-acab59839a6dfd284`
- 分支：`worktree-agent-acab59839a6dfd284`（从 main 起，已含 0a）
