package contextmanager

import (
	"context"
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

const BoundaryBlockType = "compact_boundary"

type CompactMetadata struct {
	Type             string `json:"type"`
	PreCompactTokens int    `json:"pre_compact_tokens"`
	SummarizedGroups int    `json:"summarized_groups"`
}

// Summarizer is the external Adapter used to create a durable checkpoint.
type Summarizer func(context.Context, []agent.Message) (string, error)

func NewBoundaryMessage(summary string, metadata CompactMetadata) agent.Message {
	raw, _ := json.Marshal(metadata)
	return agent.Message{
		Role: agent.RoleSystem,
		Content: []agent.ContentBlock{{
			Type:    BoundaryBlockType,
			Text:    summary,
			Content: string(raw),
		}},
	}
}

func IsBoundaryMessage(message agent.Message) bool {
	if message.Role != agent.RoleSystem {
		return false
	}
	for i := range message.Content {
		if message.Content[i].Type == BoundaryBlockType {
			return true
		}
	}
	return false
}

const BoundarySummaryPrefix = "[历史摘要] 以下是更早对话的压缩摘要，请据此延续上下文：\n\n"

func BoundaryToReplayMessages(history []agent.Message) []agent.Message {
	out := make([]agent.Message, 0, len(history))
	for _, message := range history {
		if !IsBoundaryMessage(message) {
			out = append(out, message)
			continue
		}
		summary := ""
		for i := range message.Content {
			if message.Content[i].Type == BoundaryBlockType {
				summary = message.Content[i].Text
				break
			}
		}
		out = append(out, agent.TextMessage(agent.RoleUser, BoundarySummaryPrefix+summary))
	}
	return out
}

const CompactSummaryInstructions = `你是对话历史压缩器。你的任务是把上面的对话历史压缩成一份详尽的摘要，重点保留用户的明确诉求、你已执行的动作、关键技术细节与结论，使得后续轮次在不重读全部历史的情况下也能无缝继续。

严格要求（务必遵守）：
- 只输出纯文本，绝不调用任何工具（工具调用会被拒绝并浪费这唯一的一轮）。
- 你已经拥有继续所需的全部上下文，无需再读取任何东西。
- 按下面 9 个小节组织摘要，缺项可写"无"，但小节标题必须保留。

摘要必须包含以下 9 个小节：
1. 主要诉求与意图：完整记录用户的全部明确请求与意图。
2. 关键技术概念：列出讨论到的重要技术概念、技术栈、框架。
3. 文件与代码片段：列出查看/修改/创建过的具体文件与代码段，关键处给出代码片段。
4. 错误与修复：列出遇到的错误以及如何修复的。
5. 问题解决：记录已解决的问题与仍在进行的排查。
6. 全部用户消息：逐条列出所有用户消息（不含工具结果）。
7. 待办事项：列出用户明确要求但尚未完成的任务。
8. 当前工作：详细描述在本次压缩前正在做的事情。
9. 下一步：列出最该接着做的下一步（如有）。`
