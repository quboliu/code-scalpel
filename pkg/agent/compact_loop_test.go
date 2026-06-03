package agent

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// boundaryBlockType mirrors contextmanager.BoundaryBlockType. These internal
// (package agent) tests build boundary messages literally rather than importing
// the contextmanager subpackage, which would form an import cycle (contextmanager
// imports pkg/agent).
const boundaryBlockType = "compact_boundary"

func testBoundaryMessage(summary string) Message {
	return Message{Role: RoleSystem, Content: []ContentBlock{{Type: boundaryBlockType, Text: summary, Content: `{"type":"auto"}`}}}
}

func isTestBoundary(m Message) bool {
	if m.Role != RoleSystem {
		return false
	}
	for _, b := range m.Content {
		if b.Type == boundaryBlockType {
			return true
		}
	}
	return false
}

// newLoopWithConvStore builds a minimal AgentLoop wired with a real (in-memory)
// ConversationStore, for exercising the Phase 2 compaction integration
// (maybeCompact + circuit breaker + boundary persistence) without a live LLM.
func newLoopWithConvStore(t *testing.T) (*AgentLoop, *ConversationStore, uuid.UUID) {
	t.Helper()
	sessionStore := newTestSessionStore(t)
	llm := &mockChatLLM{mockLLM: mockLLM{responses: []string{"x"}}}
	cfg := config.AgentConfig{MaxSteps: 10, StepTimeout: time.Second, MaxTimeout: 10 * time.Second}
	loop := NewAgentLoop(llm, "test-model", NewToolRegistry(), &mockExecutor{}, sessionStore, newBroadcaster(), NewContextManager(0), cfg)

	db := newConversationTestDB(t)
	convStore := NewConversationStore(db)
	loop.convStore = convStore

	userID := uuid.New()
	conv, err := convStore.GetOrCreateConversation("global", nil, userID)
	if err != nil {
		t.Fatalf("create conv: %v", err)
	}
	return loop, convStore, conv.ID
}

// TestMaybeCompact_PersistsBoundaryAndReplaces verifies a successful compaction
// persists the boundary to the store and returns [boundary]++recent.
func TestMaybeCompact_PersistsBoundaryAndReplaces(t *testing.T) {
	loop, convStore, convID := newLoopWithConvStore(t)

	recent := []Message{TextMessage(RoleUser, "最近的一轮")}
	loop.SetCompactor(
		nil, // afterBoundaryFn not used in this direct maybeCompact test
		func(_ context.Context, _ []Message) (Message, []Message, bool, error) {
			return testBoundaryMessage("摘要正文"), recent, true, nil
		},
		nil,
		3,
	)

	mc := &convMemoryContext{convID: convID}
	loaded := []Message{TextMessage(RoleUser, "很久以前"), TextMessage(RoleAssistant, "回复")}
	out := loop.maybeCompact(mc, loaded)

	if len(out) != 1+len(recent) {
		t.Fatalf("compacted history = boundary+recent = %d, got %d", 1+len(recent), len(out))
	}
	if !isTestBoundary(out[0]) {
		t.Fatal("compacted history must start with the boundary marker")
	}

	// The boundary was persisted to the store (so it survives restart).
	stored, err := convStore.LoadHistory(convID)
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	found := false
	for _, m := range stored {
		if isTestBoundary(m) {
			found = true
		}
	}
	if !found {
		t.Fatal("compaction must persist the boundary marker to the store")
	}

	// On success the failure counter is reset (zero).
	if got := loop.compactFailureCount(convID); got != 0 {
		t.Fatalf("success must reset failure counter, got %d", got)
	}
}

// TestMaybeCompact_CircuitBreaker verifies repeated summarizer failures trip the
// breaker after maxFailures, after which compaction is skipped (no death loop) and
// the input history is returned untouched for Phase 1 windowing.
func TestMaybeCompact_CircuitBreaker(t *testing.T) {
	loop, _, convID := newLoopWithConvStore(t)

	attempts := 0
	loop.SetCompactor(
		nil,
		func(_ context.Context, _ []Message) (Message, []Message, bool, error) {
			attempts++
			return Message{}, nil, false, errors.New("model down")
		},
		nil,
		3,
	)

	mc := &convMemoryContext{convID: convID}
	loaded := []Message{TextMessage(RoleUser, "history")}

	// 3 failures bump the counter to the threshold.
	for i := 0; i < 3; i++ {
		out := loop.maybeCompact(mc, loaded)
		if len(out) != len(loaded) {
			t.Fatalf("failed compaction must return input untouched (attempt %d)", i)
		}
	}
	if got := loop.compactFailureCount(convID); got != 3 {
		t.Fatalf("after 3 failures counter should be 3, got %d", got)
	}

	// 4th call: breaker tripped → compactFn must NOT be invoked again.
	before := attempts
	out := loop.maybeCompact(mc, loaded)
	if attempts != before {
		t.Fatalf("breaker should stop calling the summarizer; got %d extra calls", attempts-before)
	}
	if len(out) != len(loaded) {
		t.Fatal("breaker path must return input untouched")
	}
}

// TestMaybeCompact_NoCompactorIsNoOp confirms zero regression: without a compactor
// wired, maybeCompact returns history unchanged (pure Phase 1).
func TestMaybeCompact_NoCompactorIsNoOp(t *testing.T) {
	loop, _, convID := newLoopWithConvStore(t)
	mc := &convMemoryContext{convID: convID}
	loaded := []Message{TextMessage(RoleUser, "a"), TextMessage(RoleAssistant, "b")}
	out := loop.maybeCompact(mc, loaded)
	if len(out) != len(loaded) {
		t.Fatalf("no compactor must be a no-op, got %d want %d", len(out), len(loaded))
	}
}
