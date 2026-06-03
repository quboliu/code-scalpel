# 04 Step 1(Draw)/ Step 2(QA)集成 + live 验证（主控）

task: 202606030517-cody-conversation-memory

## 集成
- Step 1 Draw（`feat/draw-unified-loop`→main）+ Step 2 QA（flag 后）merged `7a0a0ee8`；commands.md 冲突已解。
- **关键修复 pairing bug**（`788ee5bc` 之后又一处）:回放 tool_result 还原 RoleTool（`LoadHistory` + `isAllToolResult`），见下。
- 集成 `go build ./...` + `go test ./pkg/agent/... ./pkg/api/graph/... ./pkg/api/drawchat/...` 全绿。

## 🔴 live 暴露并修复的真 bug:带工具多轮 DeepSeek 400
- 现象:draw turn 2(同会话改图)报 `deepseek 400: assistant message with 'tool_calls' must be followed by tool messages`。
- 根因:`persistMessage` 把 tool_result carrier 存成 role=user（Anthropic 式),但 `LoadHistory` **未反向还原**→回放时 tool_result 顶 user 角色,`openai_compatible` 转换器只对 `RoleTool` 发 "tool" 消息→assistant tool_calls 后无 tool 消息→400。
- 影响面:**所有带工具的多轮**(Cody/Draw/QA),非 Draw 独有;此前 Cody 验证是纯文本故未暴露。
- 修复:`LoadHistory` 对 role=user 且 blocks 全 tool_result 的消息还原 `RoleTool`(`isAllToolResult`),恢复 round-trip 对称。更新 LoadHistory 测试为正确期望。commit `be001695` 后的 pairing-fix commit。

## Step 1 Draw — live 验证（部署后,unified 路自动生效于新 UUID 会话）
- turn 1「画登录流程图」→ **✅ 出 source**(走统一循环、调 `generate_diagram_source` tool、翻译层抽 source 过 ValidateSource)。
- turn 2「给刚才那张图加忘记密码分支」(同 conversation_id)→ **✅ 无 error(400 已修)+ ✅ 出 source + 含「忘记密码」**——跨轮记忆 + 工具改图成立。
- 存储:该会话 assistant×4 / user×4(两轮全轨迹累积,含 tool_use/tool_result 配对)。
- 结论:**Draw 接入统一循环 + 工具化 + 跨轮记忆,live 验证通过。**

## Step 2 QA — 状态
- 已 merged,但**整条新路藏在 `UNIFIED_QA_ENABLED` flag 后(默认 false)**——live 现役 QA 仍走旧 `rag.AgentQAPipeline`,**零回归、安全**。
- **待 cutover 验证**(主控刻意保留为显式决策):在 live 开 `UNIFIED_QA_ENABLED=true` → 真实多轮 QA 验跨轮记忆 + 查图谱 tool + QA SSE 渲染 + console 0 → 确认 sources/graph 面板缺省隐藏不报错 → 再决定默认开 / 退役旧管线(Step 3+)。

## 结论
**Step 0/1 闭环 + pairing bug 修复,Cody 与 Draw 的带工具多轮记忆在 live 实证。** Step 2 QA 代码就位、flag-off 安全,待显式 cutover 验证。
- 后续:QA cutover 验证;contextmanager Phase 2 压缩 / Phase 3 cache;Ask 线程 id plumbing;退役 bespoke 路径 + AdvisorMessage 数据迁移(Step 3+)。
