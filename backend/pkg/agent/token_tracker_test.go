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

func TestTokenTracker_UpdateWithProvider(t *testing.T) {
	tr := NewTokenTracker()

	tr.UpdateWithProvider("deepseek", TokenUsage{InputTokens: 1000, OutputTokens: 500})
	tr.UpdateWithProvider("deepseek", TokenUsage{InputTokens: 2000, OutputTokens: 800})
	tr.UpdateWithProvider("claude", TokenUsage{InputTokens: 3000, OutputTokens: 1200})

	// Check per-provider stats
	stats := tr.ByProvider()
	if stats["deepseek"].TotalInput != 3000 || stats["deepseek"].TotalOutput != 1300 {
		t.Errorf("deepseek: got (%d, %d), want (3000, 1300)",
			stats["deepseek"].TotalInput, stats["deepseek"].TotalOutput)
	}
	if stats["deepseek"].CallCount != 2 {
		t.Errorf("deepseek call count: got %d, want 2", stats["deepseek"].CallCount)
	}
	if stats["claude"].TotalInput != 3000 || stats["claude"].TotalOutput != 1200 {
		t.Errorf("claude: got (%d, %d), want (3000, 1200)",
			stats["claude"].TotalInput, stats["claude"].TotalOutput)
	}

	// Check global totals still correct
	input, output := tr.TotalTokens()
	if input != 6000 || output != 2500 {
		t.Errorf("totals: got (%d, %d), want (6000, 2500)", input, output)
	}

	// Check last provider
	if got := tr.LastProvider(); got != "claude" {
		t.Errorf("last provider: got %q, want 'claude'", got)
	}
}

func TestTokenTracker_ByProviderSnapshot(t *testing.T) {
	tr := NewTokenTracker()
	tr.UpdateWithProvider("p1", TokenUsage{InputTokens: 100, OutputTokens: 50})

	snap := tr.ByProvider()
	snap["p1"].TotalInput = 999 // mutate snapshot

	// Original should be unchanged
	stats := tr.ByProvider()
	if stats["p1"].TotalInput != 100 {
		t.Errorf("snapshot mutation leaked: got %d, want 100", stats["p1"].TotalInput)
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
