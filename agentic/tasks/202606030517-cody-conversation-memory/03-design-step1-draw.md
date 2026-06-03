# Step 1 方案设计：Draw 表面接入统一循环（能力即 tool + 会话记忆）

承接 ADR 0016 §三/四/五/七/九 与 Step 0（统一 store + contextmanager + store-backed 流式循环 + 会话记忆）。本文件只覆盖 Step 1（Draw-as-tool）的增量设计，不重复 Step 0。

## 一、目标回顾

让 Draw 的 AI 对话路由进统一 store-backed 循环：
- 可用 tool 集 = drawtools（`generate_diagram_source` / `modify_diagram_source` / `explain_diagram` / `retrieve_diagram_template` / `borrow_diagram_style` + 图谱只读工具，与 DrawAgent skill 的 allowed_tools 一致）。
- `surface='draw'`、`entity_id=diagramId`、`conversation_id=` 前端 `activeConversationId`（**须真 UUID**）、`user_id`。
- Draw 天然获得跨轮记忆（失忆修好）+ 工具化 ReAct。

## 二、候选方案对比（核心是流式契约适配选型）

Draw 前端期望特定 SSE 词表：`chat.delta` / `source.delta` + `source.final` / `agent.thought` / `agent.tool_use` / `agent.tool_result` / `error` / `done`。
统一循环（`broadcaster` 事件）发的是另一套词表：`text_delta` / `tool_use` / `tool_result` / `step_start` / `step_complete` / `session_done` / `error` / `memory_recall` 等。

- **方案 A（采纳）——后端翻译**：在 drawchat Service 内新增「统一路径」，调用 Engine 新方法 `RunDrawChat`（异步建 session + 跑 store-backed 循环），订阅 session 事件，把统一词表**翻译**成 Draw 词表后写回同一 SSE 通道。前端**几乎不动**（仅修 `makeConversationId` → 真 UUID）。回归风险最低：HTTP/SSE 形状、handler、前端解析全不变。
- **方案 B（弃用）——改前端消费统一词表**：让前端识别 `text_delta`/`session_done`。改动面更大（draw 的 AgentInspector + Monaco 推源逻辑都要重写），回归风险高，且与「UI 保留、后端收敛」的 §四 取向相悖。

**选 A。** 理由：strangler 要求「live 现役 Draw 不能坏」，后端翻译把所有风险锁在新加的可切换路径内；旧路径完全保留。

### 关键难点：diagram 源码从哪来

旧路径里 source 来自 LLM 单发回复里的 ```engine 围栏。统一循环里，模型改为**调 `generate_diagram_source` / `modify_diagram_source` tool**，源码在这两个 tool 的 **result**（`{engine, source}` JSON）里。
→ 翻译层必须**拦截这两个 tool 的 tool_result**，从中抽 `source`，发 `source.delta` + `source.final`；其余 tool 走 `agent.tool_use` / `agent.tool_result`；模型最终自然语言走 `text_delta` → `chat.delta`。
→ 旧路径的 `ValidateSource` 关口在统一路径下，对抽出的 source 同样跑一遍（不回归 codegen discipline）。

## 三、最终方案（变更点）

### 后端

1. **`pkg/agent/engine.go` 新增 `RunDrawChat`**（仿 `RunAdvisorChatWithContext`）：
   - 入参：`userID`、`diagramID *uuid.UUID`、`conversationID *uuid.UUID`、`query`、`engine`、`source`、`systemPrompt`(draw 已组好的 system prompt 作为 `custom_prompt`/`skill_prompt`)、`allowedTools []string`、`options`。
   - 设 `options`：`surface="draw"`、`user_id`、`entity_id=diagramID`（若非空）、`conversation_id=conversationID`（若非空且为真 UUID）、`skill_mode="true"`、`skill_prompt=draw systemPrompt`（让循环用 draw 的领域 prompt + skill prompt builder）。
   - 建 session（`store.CreateSession(nil, userID, "draw", "free", inputJSON)`），`go executeFreeFormFiltered(... allowedTools)`。
   - 返回 `sessionID`。
   - **会话记忆复用 Step 0**：`conversation_id` 为真 UUID 时，`loop.beginConversationMemory` 自动加载/回放/持久化（不另造）。

2. **`pkg/api/drawchat/service.go` 新增统一路径 `runUnified`**：
   - 由 feature flag / 配置开关选择；旧 `Run`（单发 `Complete`）完全保留。
   - 组 draw system prompt（复用现有 `engineCheatsheetForRun` + paradigm + command 注入逻辑，不重写）。
   - 把当前编辑器 `source` 与 `chart_type` 拼进 query（让模型知道现状）。
   - 调 `engine.RunDrawChat(...)` 拿 sessionID，`SubscribeSession`，循环翻译事件 → `out chan ChatEvent`。
   - 翻译表见下。

3. **drawchat Service 持有 `*agent.Engine`**：经 `WithAgentEngine(engine)` 注入（nil 时回落旧路径，保证不破坏）。

### 事件翻译表（统一 → Draw）

| 统一循环 Event.Type | Draw ChatEvent.Type | 说明 |
| --- | --- | --- |
| `text_delta` / `thinking_delta` | `chat.delta` `{text}` | 模型散文增量 |
| `tool_use`（`generate_diagram_source`/`modify_diagram_source`） | `agent.tool_use` | 同时记下 tool_use_id 待抽 source |
| `tool_use`（其它） | `agent.tool_use` | inspector 时间线 |
| `tool_result`（gen/modify 的 id） | 抽 `source` → `ValidateSource` → `source.delta`+`source.final`；并发 `agent.tool_result` | source 注入画布 |
| `tool_result`（其它） | `agent.tool_result` `{id, summary}` | inspector |
| `step_start` | `agent.thought` `{text}` | "正在调用 X…" |
| `session_done` | flush 残留 → `done` | 终止 |
| `error` | `error` `{message}` | 错误 |

### 前端

4. **`web/.../draw/lib/chat-history.ts::makeConversationId`** 改为 `crypto.randomUUID()`（带 fallback）。**这是失忆修复的硬前提**——循环用 `uuid.Parse(conversation_id)` 门禁记忆，旧的 `dc_xxx` 前缀解析失败 → 记忆永不开。
5. **`useDrawAgentChat.ts`** 在请求体里带 `conversation_id`（= `activeConversationId`，已是 UUID）+ `diagram_set_id`（已有）。词表解析逻辑不动（后端已翻译成旧词表）。

## 四、兼容性 / 回滚

- 旧 `drawchat.Service.Run`（单发 `Complete`）原样保留；统一路径是新增分支，由 `WithAgentEngine` + 开关控制。开关关 / engine 为 nil → 走旧路径，零回归。
- cutover：主控 live 验证统一路径后，把开关默认打开（或删旧分支）。回滚 = 关开关。
- 前端 `makeConversationId` 改 UUID 对旧路径无害（旧路径忽略 conversation_id）。旧 localStorage 里的 `dc_` 会话仍可读（仅新会话用 UUID）。

## 五、验证方案

- `go build ./...`；`go test ./pkg/api/drawchat/... ./pkg/agent/...`（含翻译层单测：tool_result→source 抽取、ValidateSource 关口、事件映射）。
- 前端 `npm ci` + `tsc --noEmit`。
- 绝不 docker/live（主控 cutover 前 live 验证）。
