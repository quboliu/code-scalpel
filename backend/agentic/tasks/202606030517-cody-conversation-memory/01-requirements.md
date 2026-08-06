# 01 需求分析

task: 202606030517-cody-conversation-memory
级别: A（后端多轮记忆接线 + 历史回放；触及 advisor/engine/loop，加法式）

## 背景
真实对话暴露 Cody 严重缺陷：同一会话里画了图 → 被问"放进 bucket"时反问"哪张图"（忘了自己刚画的）→ 又画了张不同的 → 最后否认"我还没生成任何图"。诊断（只读 agent，file:line 实锤）确认根因：**Cody 每轮只把当前这句喂模型，从不回放前文**——虽然 `AdvisorMessage` 已落库，但读路径断了。已对标 Claude Code 2.1.88 源码（见 03 §对标）。

## 目标
1. **跨轮记忆**：每轮把该会话已持久化的历史回放进 LLM 输入，消除失忆/自我否认。
2. **token 预算窗口**：长会话不爆 context（窗口/预算截断；compaction 留后续）。
3. **ephemeral 与 durable 分层**：page_context 等每轮注入不持久；历史是 durable 回放源。

## 非目标
- 不做完整 tool_use/tool_result 全轨回放（Cody 是对话型，回放 user+assistant 终文本即可；全轨回放是 coding agent 需求，过度且引入配对复杂度）。
- 不做 compaction/摘要（v1 用简单窗口；超预算摘要列后续增强）。
- 不做"生成图落库成 artifact / 存进 bucket"（独立二级缺陷，单独立项）。
- 不做跨会话长期记忆（CLAUDE.md/memory 那层，另说）。

## 影响范围
后端：`pkg/agent/advisor.go`（加载历史）、`pkg/agent/engine.go`（透传）、`pkg/agent/loop.go`（起手 messages 前置历史）。前端无改动。

## 约束
- 遵循 CLAUDE.md 全流程 + 调试纪律（症状级验证：真实多轮对话不再失忆）。
- worktree subagent 不碰 docker/live；主控部署 + live 验证。
- 必须在 composer 四切片（draw/doc/code-agent/Cody）全 merge 后做——本任务依赖 slice-3 的 `RunAdvisorChatWithContext`（已 merge 84a50eb0）。

## 验收
- 多轮 live 对话：第 1 轮让 Cody 画图 → 第 2 轮问"你刚画的图呢" → Cody **能正确回指**，不失忆、不否认、不重画。
- 长会话不爆 context（窗口预算生效）。
- 单测：历史加载 + 窗口截断 + ephemeral 不入库。
- 无回归：现有单轮、tool 调用、四切片 @// 仍正常。
