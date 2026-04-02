package agent

import "testing"

func TestTokenTracker_Update(t *testing.T) {
	tr := NewTokenTracker()

	if got := tr.LastContextTokens(); got != 0 {
		t.Errorf("empty tracker: got %d, want 0", got)
	}

	tr.Update(TokenUsage{
		InputTokens:              1000,
		OutputTokens:             500,
		CacheCreationInputTokens: 200,
		CacheReadInputTokens:     100,
	})

	if got := tr.LastContextTokens(); got != 1800 {
		t.Errorf("context tokens: got %d, want 1800", got)
	}

	input, output := tr.TotalTokens()
	if input != 1000 || output != 500 {
		t.Errorf("totals: got (%d, %d), want (1000, 500)", input, output)
	}
}

func TestTokenTracker_UpdateFromCounts(t *testing.T) {
	tr := NewTokenTracker()

	tr.UpdateFromCounts(2000, 800)
	if got := tr.LastContextTokens(); got != 2800 {
		t.Errorf("context tokens: got %d, want 2800", got)
	}

	tr.UpdateFromCounts(3000, 1000)
	input, output := tr.TotalTokens()
	if input != 5000 || output != 1800 {
		t.Errorf("cumulative totals: got (%d, %d), want (5000, 1800)", input, output)
	}
}

func TestEstimateTokens(t *testing.T) {
	// Pure English
	english := "hello world this is a test"
	got := EstimateTokens(english)
	if got < 4 || got > 10 {
		t.Errorf("English estimate: got %d, want ~6", got)
	}

	// Pure Chinese
	chinese := "你好世界这是一个测试"
	got = EstimateTokens(chinese)
	if got < 5 || got > 12 {
		t.Errorf("Chinese estimate: got %d, want ~7", got)
	}

	// Mixed
	mixed := "hello 你好 world 世界"
	got = EstimateTokens(mixed)
	if got < 4 || got > 12 {
		t.Errorf("Mixed estimate: got %d, want ~6", got)
	}

	// Empty
	if got := EstimateTokens(""); got != 0 {
		t.Errorf("empty: got %d, want 0", got)
	}
}

func TestEstimateMessagesTokens(t *testing.T) {
	messages := []Message{
		TextMessage(RoleUser, "analyze this code"),
		{Role: RoleTool, Content: []ContentBlock{
			{Type: "tool_result", Content: "result data here"},
		}},
	}
	got := EstimateMessagesTokens(messages)
	if got <= 0 {
		t.Errorf("should estimate > 0 tokens, got %d", got)
	}
}
