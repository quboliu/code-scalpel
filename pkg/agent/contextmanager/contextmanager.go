// Package contextmanager implements the production per-run ContextSession
// Adapter for the unified Agent Harness.
package contextmanager

import "github.com/quboliu/code-scalpel/backend/pkg/agent"

const charsPerToken = 3.5

// EstimateTokens returns a conservative estimate for structured content blocks.
func EstimateTokens(blocks []agent.ContentBlock) int {
	chars := 0
	for i := range blocks {
		block := blocks[i]
		switch block.Type {
		case "text", BoundaryBlockType:
			chars += len(block.Text)
		case "image":
			chars += len(block.MediaType) + len(block.DataBase64)
		case "tool_use":
			chars += len(block.ToolName) + len(block.Input)
		case "tool_result":
			chars += len(block.ToolUseIDRef) + len(block.Content)
		default:
			chars += len(block.Text) + len(block.Content) + len(block.Input)
		}
		chars += 8
	}
	base := float64(chars) / charsPerToken
	return int(base*4.0/3.0) + 1
}

func estimateMessageTokens(message agent.Message) int {
	return EstimateTokens(message.Content) + 4
}

// groupTurns partitions a trajectory without separating tool calls from their
// results. A fresh user message starts a group; a tool-result carrier does not.
func groupTurns(history []agent.Message) [][]agent.Message {
	var groups [][]agent.Message
	var current []agent.Message
	for _, message := range history {
		if startsNewTurn(message) && len(current) > 0 {
			groups = append(groups, current)
			current = nil
		}
		current = append(current, message)
	}
	if len(current) > 0 {
		groups = append(groups, current)
	}
	return groups
}

func startsNewTurn(message agent.Message) bool {
	if message.Role != agent.RoleUser {
		return false
	}
	return len(message.Content) == 0 || !allToolResults(message.Content)
}

func allToolResults(blocks []agent.ContentBlock) bool {
	if len(blocks) == 0 {
		return false
	}
	for i := range blocks {
		if blocks[i].Type != "tool_result" {
			return false
		}
	}
	return true
}
