# 03 方案设计

task: 202606030517-cody-conversation-memory

依据 02 的根因 + Claude Code 对标。核心一句：**接上"读回路径"，每轮把已落库历史按 token 预算回放进 LLM 输入。**

## 方案（最小可行 + 对标 CC「PRIORITY 1: full-history replay」，按 Cody 对话型裁剪）

### 1. 加载历史（`pkg/agent/advisor.go Chat()`）
- 在已有 conversation 存在性检查后，**读该会话 `AdvisorMessage`**（`Where("conversation_id=?",convID).Order("created_at ASC")`），复用 `GetConversation` 同款查询。
- **token 预算窗口**：从最新往旧累加，到预算上限（建议默认 ~12000 字符 / 可配；或最近 N=20 轮，取先到者）截断；保证至少保留最近若干轮完整。**丢弃过旧的，不摘要（v1）**。
- map 成 `[]Message`：每条 `AdvisorMessage{role, content}` → `TextMessage(role, content)`。**只取 user/assistant 终文本**（Cody 持久化的就是终文本，无 tool_use/tool_result 行 → 无配对问题）。

### 2. 透传（`pkg/agent/engine.go`）
- `RunAdvisorChatWithContext`（slice-3 已加）签名扩一个 `history []Message` 入参（或在 advisor.go 里把 history 经 options/专用参数传入）。`RunAdvisorChat` 委托时传 nil/空。
- 不改其它 caller（加法式）。

### 3. 前置历史（`pkg/agent/loop.go`）
- freeform 路径起手 `messages := []Message{TextMessage(RoleUser, query)}` 改为 **`messages := append(history, TextMessage(RoleUser, query)...)`**（历史在前、当前句在后）。
- 确保历史里**不混入 page_context / system 内容**——那些仍走 systemPrompt / 每轮 ephemeral 注入（保持 02-B 的 durable/ephemeral 分层）。

### 4. ephemeral 不变
- `page_context` 维持每轮快照注入 systemPrompt（`advisor_prompt.go` 现状），**不写进 AdvisorMessage、不进回放历史**。

## 不做（明确边界）
- compaction/摘要（超预算只截断，不召唤 Haiku 摘要）——留增强。
- tool 全轨回放、artifact 落库、prompt 脱敏（43 工具/模型名）——各自独立（后两者可顺手做但非本任务核心，留 follow-up 或单独 PR）。

## 兼容性 / 回滚
- 全加法：history 入参可空（空=退回旧单轮行为）。回滚=advisor.go 不加载历史即可。
- `PublicChat` 不持久化会话 → 无历史可回放，保持现状（无 conversation 时 history 为空）。

## 验证方案
- 单测（`pkg/agent`）：① 历史按 created_at 加载并映射；② token 预算窗口截断（构造超长历史，断言只保留预算内最近若干 + 顺序正确）；③ history 为空时退回单轮；④ page_context 不进 AdvisorMessage。
- live 症状级（主控 frontend-verify + 真实多轮）：
  1. 第 1 轮：让 Cody 画一张 prometheus 图；
  2. 第 2 轮：「你刚画的那张图是什么引擎/有哪些模块」→ Cody **正确回指第 1 轮的图**，不失忆、不否认、不重画；
  3. 连续多轮后历史不爆 context（观察 token / 无报错）。
- 回归：四切片 @// + 单轮 ask 仍正常。

## 并行/派发
- 本任务**单后端 worktree subagent**即可（改 advisor/engine/loop + 单测）；无前端、无并行需求。
- 主控负责 review（重点：durable/ephemeral 不串、预算截断正确、无回归）+ merge + live 多轮验证。
