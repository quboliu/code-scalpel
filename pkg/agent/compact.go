package agent

import (
	"context"
	"fmt"
	"strings"
)

// CompactStrategy is a strategy for compressing message history.
// Multiple strategies can be chained: the ContextManager applies them
// in priority order until the token budget is satisfied.
type CompactStrategy interface {
	// Name returns the strategy's identifier.
	Name() string
	// Compact compresses a message history, returning the compacted version.
	Compact(ctx context.Context, messages []Message) ([]Message, error)
}

// SnipStrategy removes failed tool results and empty content blocks.
// This is the cheapest compression — no LLM calls, just cleanup.
type SnipStrategy struct{}

func (s *SnipStrategy) Name() string { return "snip" }

func (s *SnipStrategy) Compact(_ context.Context, messages []Message) ([]Message, error) {
	result := make([]Message, 0, len(messages))
	for _, msg := range messages {
		if msg.Role == RoleTool {
			// Remove error results (the LLM already saw them)
			var filtered []ContentBlock
			for i := range msg.Content {
				block := msg.Content[i]
				if block.Type == "tool_result" && block.IsError {
					continue // Snip error results
				}
				if block.Type == "tool_result" && block.Content == "" {
					continue // Snip empty results
				}
				filtered = append(filtered, block)
			}
			if len(filtered) > 0 {
				result = append(result, Message{Role: msg.Role, Content: filtered})
			}
			continue
		}
		result = append(result, msg)
	}
	return result, nil
}

// TruncateStrategy truncates old tool results while preserving recent ones.
// This maps to the existing ContextManager.CompactHistory behavior.
type TruncateStrategy struct {
	KeepRecent int // Number of recent message pairs to keep in full
	MaxChars   int // Max chars for truncated tool results
}

func (s *TruncateStrategy) Name() string { return "truncate" }

func (s *TruncateStrategy) Compact(_ context.Context, messages []Message) ([]Message, error) {
	keepRecent := s.KeepRecent
	if keepRecent <= 0 {
		keepRecent = 6 // Default: keep last 3 request-response pairs
	}
	maxChars := s.MaxChars
	if maxChars <= 0 {
		maxChars = 200
	}

	if len(messages) <= keepRecent {
		return messages, nil
	}

	cutoff := len(messages) - keepRecent
	result := make([]Message, len(messages))

	for i, msg := range messages {
		if i >= cutoff {
			result[i] = msg // Recent: keep full
			continue
		}

		// Older messages: truncate tool results
		if msg.Role == RoleTool {
			truncated := make([]ContentBlock, len(msg.Content))
			for j := range msg.Content {
				block := msg.Content[j]
				if block.Type == "tool_result" && len(block.Content) > maxChars {
					truncated[j] = ContentBlock{
						Type:         block.Type,
						ToolUseIDRef: block.ToolUseIDRef,
						Content:      block.Content[:maxChars] + "...(已压缩)",
						IsError:      block.IsError,
					}
				} else {
					truncated[j] = block
				}
			}
			result[i] = Message{Role: msg.Role, Content: truncated}
		} else {
			result[i] = msg
		}
	}

	return result, nil
}

// SummarizeStrategy uses an LLM call to summarize old messages into a compact summary.
// This is the most expensive but most effective compression.
type SummarizeStrategy struct {
	LLM   CompletionProvider
	Model string
}

func (s *SummarizeStrategy) Name() string { return "summarize" }

func (s *SummarizeStrategy) Compact(ctx context.Context, messages []Message) ([]Message, error) {
	if len(messages) <= 4 {
		return messages, nil
	}

	// Split: old messages to summarize + recent messages to keep
	keepRecent := 4
	oldMessages := messages[:len(messages)-keepRecent]
	recentMessages := messages[len(messages)-keepRecent:]

	// Build summary prompt from old messages
	var sb strings.Builder
	sb.WriteString("请简要总结以下对话历史中的关键发现和已完成的分析步骤。保留重要数据和结论，去掉冗余细节。\n\n")

	for i := range oldMessages {
		msg := oldMessages[i]
		fmt.Fprintf(&sb, "[%s] ", msg.Role)
		for j := range msg.Content {
			block := msg.Content[j]
			switch block.Type {
			case "text":
				sb.WriteString(block.Text)
			case "tool_use":
				fmt.Fprintf(&sb, "调用工具 %s", block.ToolName)
			case "tool_result":
				if len(block.Content) > 300 {
					sb.WriteString(block.Content[:300] + "...")
				} else {
					sb.WriteString(block.Content)
				}
			}
			sb.WriteString(" ")
		}
		sb.WriteString("\n")
	}

	result, err := s.LLM.Complete(ctx, CompletionRequest{
		Model:        s.Model,
		SystemPrompt: "你是一个对话历史压缩器。请将输入的对话历史总结为简洁的要点，保留所有关键数据和发现。",
		UserPrompt:   sb.String(),
	})
	if err != nil {
		// If summarization fails, fall back to keeping messages as-is
		return messages, nil
	}

	// Build compressed messages: summary + recent
	compressed := []Message{
		TextMessage(RoleUser, "[上下文摘要] "+result.Content),
		TextMessage(RoleAssistant, "我已了解之前的分析上下文，继续当前任务。"),
	}
	compressed = append(compressed, recentMessages...)

	return compressed, nil
}

// MessageTokenEstimator estimates the token count for a message list.
// This is a rough approximation (1 token ≈ 2 Chinese chars or 4 English chars).
func MessageTokenEstimator(messages []Message) int {
	totalChars := 0
	for i := range messages {
		msg := messages[i]
		for j := range msg.Content {
			block := msg.Content[j]
			switch block.Type {
			case "text":
				totalChars += len(block.Text)
			case "tool_use":
				totalChars += len(block.ToolName) + len(block.Input)
			case "tool_result":
				totalChars += len(block.Content)
			}
		}
	}
	// Rough estimate: 1 token ≈ 3 chars on average (mix of zh/en)
	return totalChars / 3
}
