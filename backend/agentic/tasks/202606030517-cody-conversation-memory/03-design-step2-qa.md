# Step 2 设计：Graph QA 表面接入统一循环（查图谱即 tool + 会话记忆）

task: 202606030517-cody-conversation-memory
状态：已实施（worktree，未 push）
ADR：docs/adr/0016-unified-agent-harness.md §三/§四/§五/§七/§九

---

## 一、目标回顾

把 Graph QA（`/projects/:id/graph/qa`）从 bespoke 的 `pkg/rag/agent_qa.go` ReAct 管线，
**改为路由进统一 store-backed 循环**（`AgentLoop.RunFreeForm`）：

- 可用 tool 集 = 图谱查询类 tool（已由 `RegisterGraphTools` 注册在统一 registry）
- scope：surface='qa'、entity=projectID、conversation_id=该 QA 线程真 UUID、user_id
- 收益：QA 获得**持久化跨轮记忆**（现状仅 per-request、跨刷新丢）+ 统一 ReAct + 全轨迹 tool 配对落库

## 二、关键发现：查图谱**已经是 tool**

「把查图谱包装成 tool」在 Step 0 的统一 registry 里**已经成立**：
`pkg/agent/tools/register.go:RegisterGraphTools` 已注册 `execute_cypher`、`search_entities`、
`get_callers`/`get_callees`、`list_packages`、`get_call_hotspots`、`get_entity_detail`、
`get_source_code` 等约 20 个图谱查询 tool 到同一个 `ToolRegistry`。
统一 loop（`RunFreeForm`）本就是 ReAct + 原生 tool_use + 会话记忆。

所以 Step 2 的本质不是「新写一个 query_graph tool」，而是
**把 QA 路由切到统一 loop，并把 registry 过滤到图谱查询子集**（surface tool 集注入，对称 ADR 0015 registry）。

旧的 `rag.AgentQAPipeline` 是**另起一套** planner（自写 JSON planner + 自写 synthesis），
与统一 loop 完全平行。Step 2 = 用统一 loop 替代它，旧管线 strangler 保留。

## 三、候选方案对比

| 方案 | 描述 | 取舍 |
|---|---|---|
| A：改前端打 `/agent/ask` | QA 直接走 code-agent 的 ask 入口 + session stream | 前端大改（换 endpoint + 换 SSE 消费 + 丢 QA 专属 UI 的 pipeline/graph/sources 块），回归风险高 |
| **B（采纳）**：保留 `graph/qa` 端点 + QA SSE 契约，后端换芯 | service 内新增「统一 QA runner」依赖，flag 切换；adapter 订阅统一 loop 的 session event 重发为 QA event | 前端零改（除会话 id round-trip），回归最低；旧管线整段保留 |

**选 B**：流式契约适配选「后端 adapter 转译」而非「改前端消费」，回归风险最低。

## 四、实施切片（全部加法式，默认走旧路）

### 4.1 后端：Engine.RunQA（镜像 RunAskWithContext）
`pkg/agent/engine.go` 新增 `RunQA(ctx, projectID, userID, question, conversationID, options)`：
- `options["surface"]="qa"`、`options["entity_id"]=projectID`、`options["user_id"]=userID`
- `conversationID != uuid.Nil` → `options["conversation_id"]=conversationID`（真 UUID 贯穿）→ loop 记忆开
- `options["skill_allowed_tools"]=<图谱查询 tool 白名单 CSV>` → registry 过滤到 QA tool 集
  （复用 loop 已有的 `skill_allowed_tools` 过滤路径，零新机制）
- 建 session（kind="qa"）→ `go e.executeFreeForm(...)`，返回 sessionID

QA tool 白名单常量 `QAGraphToolNames`（图谱查询 + 源码读取，不含 generation/draw/platform tool）。

### 4.2 后端：会话真源（QA 线程 UUID 贯穿）
QA 前端原本无持久 conversation UUID。新增贯穿：
- `QARequest` 加可选 `conversation_id`（DTO + service 签名）
- service 层：无 conversation_id → 用 `ConversationStore.GetOrCreateConversation(surface,entity,user)`
  按 scope 解析/新建一条（返回真 UUID）；有则直接用
- adapter 首个 SSE 事件 emit `conversation`（带 conversation_id），前端持久化 + 下轮带回
- **本步前端只做最小 round-trip**（task store 存 conversationId + 下轮 body 带上），不动 QA UI 结构

### 4.3 后端：流式 adapter（统一 loop event → QA SSE event）
`pkg/api/graph` 新增 `unified_qa.go`：
- 订阅 `engine.SubscribeSession(sessionID)`，把统一 loop event 转译：
  - `tool_use` → QA `tool_start`（tool_name）
  - `tool_result`/`step_complete` → QA `tool_result`（status/output/duration）
  - `text_delta` → QA `delta`（content）
  - `session_done` → QA `done`（answer 已通过 delta 累积）/ `error` → QA `error`
- 首发 `conversation`（conversation_id）让前端记住线程
- sources/graph/pipeline 块在统一 loop 下不再天然产出（不再走 RAG 检索），
  QA UI 这些块为「有则显示」，缺省自然隐藏——不破坏渲染

### 4.4 wiring（router.go）
`graphService.SetUnifiedQARunner(agentEngine, convStore)` + flag（env `UNIFIED_QA_ENABLED`，默认 false）。
`Service.AskQuestionStream` / `AskQuestion`：flag 开 且 runner 在 → 走统一；否则旧 `agentQAPipeline`。

## 五、会话 id 怎么贯穿（不延后，做全后端 + 最小前端）

- 真 UUID 来源：`ConversationStore`（Step 0 的统一会话表 `conversations`），surface='qa'+entity=projectID+user 唯一一条 scope
- 后端：无 id → get-or-create 返回；有 id → 直接用并 `GetOrCreateConversationByID`
- 前端：task store 存 `conversationId`，首发 `conversation` 事件写入，下一轮 POST body 带 `conversation_id`
- 即得跨轮 + 跨刷新（只要前端把 conversationId 落 localStorage / task 持久；本步落 task entry，跨刷新留后续）

## 六、兼容性 / 回滚

- flag 默认 false → live QA 完全走旧 `rag.AgentQAPipeline`，零行为变化
- 旧管线代码整段保留，不删
- 回滚 = flag 关（或 unset runner）
- cutover：主控在 live 上开 flag、跑真实 QA、`frontend-verify` 验 console 0 + 多轮记忆生效后，再考虑默认开/退役旧管线（Step 3+）

## 七、不碰

- 不碰 Step 0 的 store/contextmanager 核心、不碰 `loop.go` 记忆机制（只复用）
- 不碰 draw/doc/cody 表面、不碰 `pkg/api/drawchat`（Step 1 并行）
- 不动用户分支
