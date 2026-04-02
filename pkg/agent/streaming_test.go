package agent

import "testing"

func TestStreamAssembler_TextOnly(t *testing.T) {
	a := NewStreamAssembler()

	a.Feed(StreamEvent{Type: "text_delta", Text: "Hello "})
	a.Feed(StreamEvent{Type: "text_delta", Text: "world"})
	a.Feed(StreamEvent{Type: "message_end", StopReason: StopReasonEndTurn, PromptTokens: 100, CompletionTokens: 50})

	result := a.Result()

	if result.StopReason != StopReasonEndTurn {
		t.Errorf("stop reason: got %s, want end_turn", result.StopReason)
	}
	if result.PromptTokens != 100 || result.CompletionTokens != 50 {
		t.Errorf("usage: got (%d, %d), want (100, 50)", result.PromptTokens, result.CompletionTokens)
	}
	text := ExtractText(result.Content)
	if text != "Hello world" {
		t.Errorf("text: got %q, want %q", text, "Hello world")
	}
}

func TestStreamAssembler_ToolUse(t *testing.T) {
	a := NewStreamAssembler()

	a.Feed(StreamEvent{Type: "text_delta", Text: "Let me check..."})
	a.Feed(StreamEvent{Type: "tool_use_start", ToolUseID: "tu_1", ToolName: "list_packages"})
	a.Feed(StreamEvent{Type: "tool_use_delta", ToolUseID: "tu_1", InputJSON: `{"project`})
	completed := a.Feed(StreamEvent{Type: "tool_use_end", ToolUseID: "tu_1", InputJSON: `{"project_id":"abc"}`})

	if completed == nil {
		t.Fatal("expected completed tool_use on end event")
	}
	if completed.Name != "list_packages" {
		t.Errorf("tool name: got %s, want list_packages", completed.Name)
	}
	if string(completed.InputBuf) != `{"project_id":"abc"}` {
		t.Errorf("input: got %s", string(completed.InputBuf))
	}

	a.Feed(StreamEvent{Type: "message_end", StopReason: StopReasonToolUse, PromptTokens: 200, CompletionTokens: 100})

	result := a.Result()
	if result.StopReason != StopReasonToolUse {
		t.Errorf("stop reason: got %s, want tool_use", result.StopReason)
	}

	toolUses := ExtractToolUses(result.Content)
	if len(toolUses) != 1 {
		t.Fatalf("expected 1 tool_use, got %d", len(toolUses))
	}
	if toolUses[0].ToolName != "list_packages" {
		t.Errorf("tool name: got %s", toolUses[0].ToolName)
	}
}

func TestStreamAssembler_MultipleToolUses(t *testing.T) {
	a := NewStreamAssembler()

	a.Feed(StreamEvent{Type: "tool_use_start", ToolUseID: "tu_1", ToolName: "tool_a"})
	c1 := a.Feed(StreamEvent{Type: "tool_use_end", ToolUseID: "tu_1", InputJSON: `{"a":1}`})

	a.Feed(StreamEvent{Type: "tool_use_start", ToolUseID: "tu_2", ToolName: "tool_b"})
	c2 := a.Feed(StreamEvent{Type: "tool_use_end", ToolUseID: "tu_2", InputJSON: `{"b":2}`})

	if c1 == nil || c2 == nil {
		t.Fatal("both tools should be completed")
	}

	completed := a.CompletedToolUses()
	if len(completed) != 2 {
		t.Errorf("expected 2 completed, got %d", len(completed))
	}
}

func TestStreamAssembler_PartialDelta(t *testing.T) {
	a := NewStreamAssembler()

	a.Feed(StreamEvent{Type: "tool_use_start", ToolUseID: "tu_1", ToolName: "test"})
	a.Feed(StreamEvent{Type: "tool_use_delta", ToolUseID: "tu_1", InputJSON: `{"ke`})
	a.Feed(StreamEvent{Type: "tool_use_delta", ToolUseID: "tu_1", InputJSON: `y":"val`})
	// End without full InputJSON — should use accumulated buffer
	completed := a.Feed(StreamEvent{Type: "tool_use_end", ToolUseID: "tu_1"})

	if completed == nil {
		t.Fatal("expected completed tool_use")
	}
	if string(completed.InputBuf) != `{"key":"val` {
		t.Errorf("accumulated input: got %q", string(completed.InputBuf))
	}
}
