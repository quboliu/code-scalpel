package agent

import (
	"context"
	"testing"
)

func TestContextWindowManager_ShouldCompact(t *testing.T) {
	tracker := NewTokenTracker()
	cfg := DefaultContextWindowConfig()
	strategies := []CompactStrategy{&SnipStrategy{}}
	mgr := NewContextWindowManager(cfg, tracker, strategies)

	// No usage yet → CompactNone
	if got := mgr.ShouldCompact(); got != CompactNone {
		t.Errorf("empty tracker: got %d, want CompactNone", got)
	}

	// 50% usage → CompactNone
	effective := mgr.EffectiveWindowSize() // 180000
	tracker.UpdateFromCounts(effective/2, 0)
	if got := mgr.ShouldCompact(); got != CompactNone {
		t.Errorf("50%% usage: got %d, want CompactNone", got)
	}

	// 75% usage → CompactWarning
	tracker.UpdateFromCounts(int(float64(effective)*0.75), 0)
	if got := mgr.ShouldCompact(); got != CompactWarning {
		t.Errorf("75%% usage: got %d, want CompactWarning", got)
	}

	// 88% usage → CompactAuto
	tracker.UpdateFromCounts(int(float64(effective)*0.88), 0)
	if got := mgr.ShouldCompact(); got != CompactAuto {
		t.Errorf("88%% usage: got %d, want CompactAuto", got)
	}

	// 96% usage → CompactBlocking
	tracker.UpdateFromCounts(int(float64(effective)*0.96), 0)
	if got := mgr.ShouldCompact(); got != CompactBlocking {
		t.Errorf("96%% usage: got %d, want CompactBlocking", got)
	}
}

func TestContextWindowManager_CircuitBreaker(t *testing.T) {
	tracker := NewTokenTracker()
	cfg := DefaultContextWindowConfig()
	cfg.MaxConsecutiveFailures = 2
	strategies := []CompactStrategy{&SnipStrategy{}}
	mgr := NewContextWindowManager(cfg, tracker, strategies)

	// Push usage above auto-compact threshold
	effective := mgr.EffectiveWindowSize()
	tracker.UpdateFromCounts(int(float64(effective)*0.90), 0)

	mgr.RecordFailure()
	if got := mgr.ShouldCompact(); got == CompactCircuitBreaker {
		t.Error("1 failure should not trip circuit breaker")
	}

	mgr.RecordFailure()
	if got := mgr.ShouldCompact(); got != CompactCircuitBreaker {
		t.Errorf("2 failures: got %d, want CompactCircuitBreaker", got)
	}

	// Reset clears the breaker
	mgr.RecordSuccess()
	if got := mgr.ShouldCompact(); got == CompactCircuitBreaker {
		t.Error("after RecordSuccess, circuit breaker should be cleared")
	}
}

func TestContextWindowManager_RunCompact(t *testing.T) {
	tracker := NewTokenTracker()
	cfg := DefaultContextWindowConfig()
	strategies := []CompactStrategy{
		&TruncateStrategy{KeepRecent: 2, MaxChars: 50},
	}
	mgr := NewContextWindowManager(cfg, tracker, strategies)

	messages := []Message{
		TextMessage(RoleUser, "query"),
		{Role: RoleTool, Content: []ContentBlock{
			{Type: "tool_result", ToolUseIDRef: "t1", Content: longString(500)},
		}},
		TextMessage(RoleAssistant, "thinking..."),
		{Role: RoleTool, Content: []ContentBlock{
			{Type: "tool_result", ToolUseIDRef: "t2", Content: longString(500)},
		}},
		TextMessage(RoleAssistant, "final answer"),
	}

	compacted, result, err := mgr.RunCompact(context.Background(), messages)
	if err != nil {
		t.Fatalf("RunCompact error: %v", err)
	}
	if result == nil {
		t.Fatal("expected a compact result")
	}
	if result.Strategy != "truncate" {
		t.Errorf("strategy: got %s, want truncate", result.Strategy)
	}
	if result.AfterTokens >= result.BeforeTokens {
		t.Errorf("compact should reduce tokens: before=%d, after=%d",
			result.BeforeTokens, result.AfterTokens)
	}

	// First tool result should be truncated, last messages kept full
	firstToolResult := ""
	for _, msg := range compacted {
		if msg.Role == RoleTool && len(msg.Content) > 0 {
			firstToolResult = msg.Content[0].Content
			break
		}
	}
	if len(firstToolResult) > 100 {
		t.Errorf("first tool result should be truncated, got %d chars", len(firstToolResult))
	}
}

func longString(n int) string {
	b := make([]byte, n)
	for i := range b {
		b[i] = 'x'
	}
	return string(b)
}
