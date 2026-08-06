package rag

// 历史：本文件曾承载 bespoke 的 AgentQAPipeline（图谱问答的 tool-use 循环 + 文生
// Cypher 合成）。ADR 0016 Step 5 退役旧路后，流式 QA 由统一 Agent Harness 循环承担
// （pkg/agent 的 store-backed loop + hybrid_retrieve 工具），AgentQAPipeline 及其全部
// 私有 helper 已删除。此处仅保留仍被 QA SSE 层（pkg/api/graph）复用的两个流式事件
// 类型，作为 QA 事件协议的共享定义。

// QAEvent is emitted during the QA loop for streaming to the frontend.
type QAEvent struct {
	Type string `json:"type"` // "thinking", "tool_start", "tool_result", "answering", "delta", "done"
	Data any    `json:"data"`
}

// QAEventCallback is called for each event during the QA loop.
type QAEventCallback func(event QAEvent)
