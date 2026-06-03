# Step 1 交付总结：Draw 接入统一 store-backed 循环

任务：统一 Agent Harness Step 1（Draw-as-tool）。worktree `agent-acf8fa66d535de5d5`，分支 `feat/draw-unified-loop`，base = main `42b2db85`（含 Step 0 全套）。

## 1. 需求分析摘要
让 Draw 的 AI 对话路由进 Step 0 的统一 store-backed 循环：能力即 tool（drawtools）、surface=draw、entity=diagram、conversation=前端 activeConversationId（须真 UUID）、user_id。Draw 由此天然获得跨轮记忆（修失忆）+ 工具化 ReAct。硬约束：strangler——旧 `drawchat` 单发路径保留可用，新路径加法式可切换，live 现役 Draw 不能坏。

## 2. 现状分析摘要
- 旧 Draw：`drawchat/service.go::Run` 单发 `provider.Complete()`，`Request.History` 被 ignored（失忆根源）；source 来自 LLM 回复里的 ```engine 围栏，过 `ValidateSource` 关口。
- 统一循环：`loop.RunFreeForm`（store-backed 流式）含 Step 0 `beginConversationMemory`/`persistMessage`，门禁 = `options[conversation_id]` 为真 UUID + `user_id`。**关键发现**：`executeFreeFormFiltered` 是无记忆的 planner 兜底路径，**不能用**；带记忆的是 `executeFreeForm → loop.RunFreeForm`，靠 `options[skill_allowed_tools]` 过滤 registry。
- 前端 `makeConversationId` 返回 `dc_xxx` 前缀（非 UUID）→ 后端 `uuid.Parse` 必失败 → 记忆永不开（必须修）。

## 3. 设计方案摘要
- 流式契约：选**后端翻译**（方案 A，回归风险最低）。新 `runUnified` 调 Engine `RunDrawChat` 跑 store-backed 循环，订阅 session 事件，翻译统一词表→Draw 词表。diagram 源码从 `generate_diagram_source`/`modify_diagram_source` 的 **tool result** 抽出（不是 LLM 散文），过 `ValidateSource` 后发 `source.delta`+`source.final`。
- 切换：`unifiedEnabled` = 引擎已注入 且 带真 UUID conversation_id；否则回落旧单发。
- 详见 `03-design-step1-draw.md`。

## 4. 实施内容
后端：
- `pkg/agent/engine.go`：新增 `DrawChatParams` + `RunDrawChat`（建 draw session，options 带 surface/entity_id/conversation_id/user_id + skill_mode/skill_slug/skill_prompt/skill_allowed_tools，走 `executeFreeForm`）。
- `pkg/api/drawchat/service_unified.go`（新）：`WithAgentEngine`、`unifiedEnabled`、`runUnified`（复用旧 system prompt 组装 + @ 解析）、`translateLoopEvents`/`translateOne`（事件映射）、`emitSourceFromToolResult`（抽 source + ValidateSource 关口）；`drawAllowedTools` 白名单镜像 SKILL.md。
- `pkg/api/drawchat/service.go`：Service 加 `engine` 字段；`Run` 顶部按 `unifiedEnabled` 分流。
- `pkg/api/drawchat/dto.go`：`Request` 加 `conversation_id`。
- `pkg/api/router.go`：`drawChatService.WithAgentEngine(agentEngine)`（引擎建好后注入）。

前端：
- `web/.../draw/lib/chat-history.ts`：`makeConversationId` → `crypto.randomUUID()`（带 v4 fallback）。
- `web/.../draw/hooks/useDrawAgentChat.ts`：请求体带 `conversation_id`（= activeConversationId）。

测试：
- `pkg/api/drawchat/service_unified_test.go`（新）：覆盖 text_delta→chat.delta、source 工具流（tool_use→tool_result 抽 source→source.delta+final）、非 source 工具不发 source、ValidateSource 拒绝 SQL DDL、session_done/error 终止。

## 5. 验证结果
- `go build ./...` 通过。
- `go test ./pkg/api/drawchat/... ./pkg/agent/...` 全绿（含新增翻译层单测）。
- `go vet ./pkg/api/drawchat/... ./pkg/agent/` 无警告。
- 前端 `npm ci`（本 worktree 独立装，未 symlink 他 worktree）+ `npx tsc --noEmit` EXIT=0。
- **未做 docker/live**（按约束；live cutover 由主控验证）。

## 6. 交付总结与闭环结论
代码侧 Step 1 闭环：Draw 可路由进统一 store-backed 循环并获跨轮记忆，旧单发路径完整保留、可随时回落。**未闭环项 = live 验证 + cutover**（主控做，见下）。

### 还需主控做什么才能 live cutover
1. 起隔离栈跑新路：前端发真 UUID conversation_id（已改），后端引擎已注入 → 走 `runUnified`。
2. 用 `frontend-verify` 在 live 上做症状级验证：(a) Draw 多轮对话——第二轮问"你刚画了什么"应能记起（失忆修好）；(b) 画图出 source 注入画布正常；(c) ValidateSource 拒绝路径（让 mermaid 画 mysql 架构）仍弹结构化 error。
3. 确认统一路径的工具 ReAct 在 DeepSeek function-calling 下稳定（ADR 0016 §三风险点）；若不稳，loop 的 planner 兜底仍在（但 planner 路径无记忆——需评估）。
4. cutover 后可考虑让前端始终带 UUID conversation_id（已是默认），旧单发路径仅作 engine 未注入时的降级。
5. 合并策略：rebase 到 main 后 merge；与 Step 2（QA-as-tool）代码不相交，可独立合。
