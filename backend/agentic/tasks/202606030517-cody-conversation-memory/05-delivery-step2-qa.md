# Step 2 交付：Graph QA 接入统一循环（查图谱即 tool + 会话记忆）

task: 202606030517-cody-conversation-memory
分支：worktree-agent-a39668762ea399ad7（从 main，含 Step 0 全套）
状态：代码侧闭环（worktree，未 push）；live cutover 待主控

## 一、做了什么

把 Graph QA（`/projects/:id/graph/qa` SSE）**加法式**改造成可路由进统一 store-backed 循环：

1. **查图谱即 tool（已成立，无需新写）**：图谱查询能力本就是统一 registry 里的 tool
   （`RegisterGraphTools` 注册的 execute_cypher / search_entities / get_callers / ...）。
   Step 2 = 把 QA 路由切到统一 loop 并把 registry 过滤到这个子集。
2. **`Engine.RunQA`**（`pkg/agent/engine.go`）：镜像 `RunAskWithContext`，
   set surface='qa' / entity=projectID / user_id / conversation_id，
   并用 `skill_allowed_tools=QAGraphToolNames` 走 loop 既有过滤路径注入 QA tool 集。
3. **流式 adapter**（`pkg/api/graph/unified_qa.go`）：订阅统一 loop 的 session event，
   转译为 QA SSE 契约（tool_use→tool_start、step_complete→tool_result、text_delta→delta、
   session_done→done、error→error），并首发 `conversation` 事件带回 thread id。
4. **会话 id 贯穿**：`QARequest` 加 `conversation_id`；service 用统一 `ConversationStore`
   按 scope get-or-create 真 UUID；前端 task store 存 conversationId 并下轮带回。
5. **flag 切换**：`UNIFIED_QA_ENABLED`（默认 false）+ `SetUnifiedQARunner` 注入。
   关 → live QA 完全走旧 `rag.AgentQAPipeline`，零行为变化。

## 二、新增 / 改动文件

后端：
- `pkg/agent/engine.go`：+ `QAGraphToolNames`、+ `RunQA(...)`
- `pkg/api/graph/unified_qa.go`（新）：runner/resolver 接口、`SetUnifiedQARunner`、
  `AskQuestionStreamUnified`、`relayUnifiedQAEvents`、`translateUnifiedEvent`、`resolveQAConversation`
- `pkg/api/graph/service.go`：Service 加 unifiedQARunner / qaConvStore / unifiedQAEnabled 字段
- `pkg/api/graph/dto.go`：`QARequest.ConversationID`
- `pkg/api/graph/handler.go`：`askQuestionSSE` 加 conversationID 参数 + 统一路径分支
- `pkg/api/router.go`：`graphService.SetUnifiedQARunner(agentEngine, convStore, flag)`
- `internal/config/config.go`：`AgentConfig.UnifiedQAEnabled`（env `UNIFIED_QA_ENABLED`）
- `pkg/api/graph/unified_qa_test.go`（新）：translate 6 用例 + 编译期接口守卫

前端：
- `web/app/src/stores/useTaskStore.ts`：TaskEntry 加 conversationId；
  startQATask 带回 prior conversationId + body 带 `conversation_id`；处理 `conversation` SSE 事件

文档：03-design-step2-qa.md / 04-verification-step2-qa.md / 05（本文）/ commands.md

## 三、options 怎么带 scope

`RunQA` 内：`options["surface"]="qa"`、`options["entity_id"]=projectID`、
`options["user_id"]=userID`、`options["conversation_id"]=convID`（真 UUID）、
`options["skill_allowed_tools"]=strings.Join(QAGraphToolNames,",")`。
loop 的 `beginConversationMemory` 据 conversation_id + user_id 解析会话并回放历史 → 跨轮记忆。

## 四、会话 id 怎么贯穿（未延后）

- 真 UUID 来源 = 统一 `conversations` 表（Step 0），scope = {surface='qa', entity=projectID, user}
- 后端：无 id → `GetOrCreateConversation` 按 scope 建；有 id → `GetOrCreateConversationByID`
- adapter 首发 `conversation` 事件回传 id；前端落 task entry，下轮 body 带回
- 跨刷新：本步落在 task store（内存）。**跨刷新持久（localStorage）留作小后续**——
  当前实现已能跨轮（同一会话内连续提问），跨浏览器刷新的持久化是增量项，不阻塞 cutover。

## 五、流式契约适配选型 + 风险

- 选 **后端 adapter 转译**（保留 `graph/qa` 端点 + QA SSE 契约），前端零结构改动 → 回归最低
- 风险点：
  - 统一 loop 下不再走 RAG 检索，故 `retrieval`(sources) / `pipeline` / `graph` 块自然不产出；
    QA UI 这些块是「有则显示」，缺省隐藏，不破坏渲染（但视觉上比旧路少了 sources/graph 面板）
  - `cypher`/`columns`/`rows` 表格块旧路由 RAG 直接产出；统一路下 cypher 走 execute_cypher tool，
    结果在 tool_result 文本里，不再单独填 done.columns/rows——表格块缺省隐藏。
    （如需恢复，后续可在 adapter 解析 execute_cypher tool_result 回填，属增强项）
  - delta 双发：已规避——统一路径传 nil tokenCb，只由 eventCb 发 `delta`

## 六、旧管线保留 + cutover 方式

- `rag.AgentQAPipeline` + service 的 `AskQuestionStream`/`AskQuestion` 旧路径**整段保留不删**
- flag 默认 false → 全部请求走旧路；回滚 = flag 关
- **cutover 前主控要做**：
  1. live 隔离栈开 `UNIFIED_QA_ENABLED=true`
  2. 真实多轮 QA（第一轮提问 → 第二轮引用第一轮结论，验跨轮记忆生效）
  3. `frontend-verify` puppeteer：QA 页 console error 0 + tool_start/tool_result/delta 渲染正常
  4. 确认 sources/graph 块缺省隐藏不报错后，再决定是否默认开 / 退役旧管线（Step 3+）

## 七、闭环结论

代码侧最小闭环达成：go build / go vet / 相关 go test / 前端 npm ci + tsc 全绿；
新增 adapter 有单测 + 编译期接口守卫。**未碰** Step 0 核心 / draw / doc / cody / drawchat / 用户分支。
唯一开口：跨浏览器刷新持久化（localStorage）作小后续；cutover 的 live 症状级验证待主控。
