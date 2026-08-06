# 02 现状分析（根因 + 对标）

task: 202606030517-cody-conversation-memory

## A. Cody 现状根因（只读诊断 agent，file:line 实锤）

### 主因：每轮无状态，历史不回喂 LLM
- `pkg/agent/loop.go:157 / :397`：每个 session 起手 `messages := []Message{TextMessage(RoleUser, query)}`——**只塞当前句**，无任何历史加载步骤。
- `pkg/agent/advisor.go:49-119 Chat()`：拿到 `conversationID` 后只 `First(&conv)` 查**会话是否存在**（:57），**从不读 `AdvisorMessage` 行**喂模型；末尾把当前轮 userMsg(:77)/assistantMsg(:105) 写库。
- 前端 `useAdvisorStore`：只发 `{message, conversation_id, page_context}`，历史在前端 state 里但**从不回传**。

→ 每轮都是"失忆重生的单轮 agent"。这解释了对话里的失忆(a)、重画(b)、自我否认(c)。

### 关键事实：历史其实已持久化，缺的是"读回重放"
- `internal/models/advisor.go`：有 `AdvisorConversation` + `AdvisorMessage`（含 role/content），`GetConversation`(advisor.go:190-197) 已能按 `created_at ASC` 读出整段。
- **写路径在、读回路径断**。修复 = 接上读回路径，不需新建持久化。

### 二级缺陷（本任务不修，记录）
- 生成的图是 ephemeral 文本，未落库成 DiagramSet/artifact（`drawtools/generate_source.go:102-105` 只返回 `{engine,source}`）；无"存到 bucket"动作（`page-context.ts` 动作白名单仅导航）→ "放进 bucket"无对象可放。
- 系统提示泄漏 `43 工具 / deepseek-chat`（`advisor_prompt.go:74-75`）→ 信息暴露。
- page_context 每轮快照、前文 page 不在历史 → 跨轮 page 名漂移。

## B. 对标 Claude Code 2.1.88（study agent，源码 file:line）

| 机制 | Claude Code 做法 | 对 Cody 的启示 |
| --- | --- | --- |
| **每轮 messages** | `query.ts` 全量回放 `state.messages`（user/assistant/tool_use/tool_result 全留）；turn 末 `messages=[...prev,...assistant,...toolResults]` 累积 | Cody 缺的就是这步——把已落库历史回放 |
| **持久化** | `sessionStorage.ts` JSONL 一行一条 `TranscriptMessage{uuid,parentUuid,...}`；resume 走 parentUuid 链重建 | Cody 已有 DB 行 + created_at 线性序，**比 JSONL 更简单**，直接按序读即可，无需 parentUuid 链 |
| **compaction** | 超 token 阈值→Haiku 摘要 + 保留最近 N + compact boundary marker；`getMessagesAfterCompactBoundary` | Cody v1 用**简单窗口/预算截断**；摘要 compaction 留后续 |
| **tool 配对** | tool_use 与 tool_result 在链里成对，`tool_use_id` 关联 | Cody 回放**只取 user+assistant 终文本**→天然无配对问题（对话型够用） |
| **ephemeral vs durable** | systemPrompt/userContext 每轮注入不写盘；attachment/历史写盘 | Cody page_context 保持每轮注入不入库；历史回放为 durable |
| **长期记忆** | extractMemories/session memory 异步抽取，作只读注入，与历史分层 | Cody 跨会话记忆是另一层，本任务不碰 |

## C. 结论：本任务要动的
接上"读回路径"：`advisor.go Chat()` 加载该会话 `AdvisorMessage`（按 created_at，**token 预算窗口**），map 成 `[]Message`（user/assistant 终文本），经 `RunAdvisorChatWithContext`（slice-3 已加）透传进 `loop.go`，在起手 `messages` **前置历史**再调模型。page_context 维持每轮 ephemeral 注入。
