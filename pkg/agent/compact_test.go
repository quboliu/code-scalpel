package agent

import (
	"context"
	"strings"
	"testing"
)

func TestSnipStrategy(t *testing.T) {
	messages := []Message{
		TextMessage(RoleUser, "分析项目"),
		{Role: RoleAssistant, Content: []ContentBlock{
			{Type: "tool_use", ToolUseID: "tu1", ToolName: "list_packages", Input: []byte(`{}`)},
		}},
		{Role: RoleTool, Content: []ContentBlock{
			{Type: "tool_result", ToolUseIDRef: "tu1", Content: `[{"name":"pkg/api"}]`},
		}},
		{Role: RoleAssistant, Content: []ContentBlock{
			{Type: "tool_use", ToolUseID: "tu2", ToolName: "get_callers", Input: []byte(`{}`)},
		}},
		{Role: RoleTool, Content: []ContentBlock{
			{Type: "tool_result", ToolUseIDRef: "tu2", Content: "", IsError: true},
		}},
	}

	strategy := &SnipStrategy{}
	result, err := strategy.Compact(context.Background(), messages)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	// The error tool_result should be snipped
	if len(result) != 4 { // user, assistant(tu1), tool(tu1 result), assistant(tu2)
		t.Errorf("expected 4 messages after snip, got %d", len(result))
	}
}

func TestTruncateStrategy(t *testing.T) {
	longResult := strings.Repeat("x", 500)
	messages := []Message{
		TextMessage(RoleUser, "start"),
		{Role: RoleTool, Content: []ContentBlock{
			{Type: "tool_result", ToolUseIDRef: "tu1", Content: longResult},
		}},
		TextMessage(RoleUser, "middle"),
		{Role: RoleTool, Content: []ContentBlock{
			{Type: "tool_result", ToolUseIDRef: "tu2", Content: longResult},
		}},
		TextMessage(RoleUser, "recent1"),
		TextMessage(RoleAssistant, "recent2"),
		TextMessage(RoleUser, "recent3"),
		TextMessage(RoleAssistant, "recent4"),
	}

	strategy := &TruncateStrategy{KeepRecent: 4, MaxChars: 100}
	result, err := strategy.Compact(context.Background(), messages)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	// Old tool results should be truncated
	for i, msg := range result {
		if i >= 4 { // Recent messages should be unchanged
			continue
		}
		if msg.Role == RoleTool {
			for _, block := range msg.Content {
				if block.Type == "tool_result" && len(block.Content) > 120 {
					t.Errorf("message %d tool_result not truncated: len=%d", i, len(block.Content))
				}
			}
		}
	}

	// Recent messages should be unchanged
	if result[4].Content[0].Text != "recent1" {
		t.Error("recent messages should be preserved")
	}
}

func TestMessageTokenEstimator(t *testing.T) {
	messages := []Message{
		TextMessage(RoleUser, "Hello world"),                    // 11 chars
		TextMessage(RoleAssistant, strings.Repeat("a", 300)),  // 300 chars
	}

	tokens := MessageTokenEstimator(messages)
	// (11 + 300) / 3 ≈ 103
	if tokens < 90 || tokens > 120 {
		t.Errorf("expected ~103 tokens, got %d", tokens)
	}
}
