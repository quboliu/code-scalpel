package graph

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
)

// failingRunner is a UnifiedQARunner whose RunQA always fails — simulating the unified
// loop being unable to start a QA turn (the precise condition the cypher-only fallback
// must cover, parity with the legacy AskQuestion priority chain).
type failingRunner struct{}

func (failingRunner) RunQA(ctx context.Context, projectID, userID uuid.UUID, question string, conversationID uuid.UUID, options map[string]string) (uuid.UUID, error) {
	return uuid.Nil, errors.New("loop unavailable")
}
func (failingRunner) SubscribeSession(sessionID uuid.UUID) chan agent.Event        { return nil }
func (failingRunner) UnsubscribeSession(sessionID uuid.UUID, ch chan agent.Event)  {}
func (failingRunner) GetSession(sessionID uuid.UUID) (*agent.SessionResult, error) { return nil, nil }

// stubConvResolver hands back a fixed conversation id so resolveQAConversation succeeds
// without a DB (the thread-id emission must precede the fallback).
type stubConvResolver struct{ id uuid.UUID }

func (s stubConvResolver) GetOrCreateConversationByID(convID uuid.UUID, surface string, entityID *uuid.UUID, userID uuid.UUID) (*models.Conversation, error) {
	return &models.Conversation{ID: s.id}, nil
}
func (s stubConvResolver) GetOrCreateConversation(surface string, entityID *uuid.UUID, userID uuid.UUID) (*models.Conversation, error) {
	return &models.Conversation{ID: s.id}, nil
}

// TestUnifiedQAFallsBackToCypherOnlyWhenLoopUnavailable asserts that when RunQA fails,
// AskQuestionStreamUnified does NOT dead-end: it emits the conversation id, then routes to
// the cypher-only fallback. Here the fallback itself fails fast (no llmProvider wired), so
// we assert the returned error is the *wrapped* fallback error — proving the fallback
// branch was taken rather than the raw RunQA error being surfaced. This is the equivalent
// migration of the legacy degrade-to-cypher-only behavior (service.go:972-989).
func TestUnifiedQAFallsBackToCypherOnlyWhenLoopUnavailable(t *testing.T) {
	convID := uuid.New()
	projectID := uuid.New()
	userID := uuid.New()
	db := newLayoutRebuildTestDB(t)
	insertLayoutRebuildProject(t, db, projectID, userID)
	svc := &Service{
		repo:            NewGormRepository(db),
		unifiedQARunner: failingRunner{},
		qaConvStore:     stubConvResolver{id: convID},
		// llmProvider intentionally nil → askQuestionCypherOnly returns
		// "LLM provider is not configured" before touching neo4j.
	}

	var events []rag.QAEvent
	cb := func(e rag.QAEvent) { events = append(events, e) }

	_, err := svc.AskQuestionStreamUnified(context.Background(), projectID, userID, "what calls Foo?", "", nil, cb)
	if err == nil {
		t.Fatal("expected wrapped fallback error when both loop and fallback fail")
	}
	// The error must mention BOTH the loop failure and the fallback failure, proving we did
	// not just return the raw RunQA error — we attempted the cypher-only fallback.
	msg := err.Error()
	if !strings.Contains(msg, "loop unavailable") || !strings.Contains(msg, "cypher-only fallback failed") {
		t.Fatalf("expected wrapped loop+fallback error, got %q", msg)
	}

	// The conversation id must have been emitted before the fallback (so the client can
	// persist the thread even on the degraded path).
	if findType(events, "conversation") == nil {
		t.Fatalf("expected leading conversation event, got %+v", events)
	}
}

// TestUnifiedQACypherOnlyStreamGatesOnLLMProvider asserts the streaming cypher-only
// envelope refuses gracefully (returns an error, no panic / partial SSE) when no LLM
// provider is configured — the same guard askQuestionCypherOnly enforces. This pins the
// reuse boundary: the streaming envelope delegates to the legacy method, inheriting its
// precondition checks rather than re-implementing them.
func TestUnifiedQACypherOnlyStreamGatesOnLLMProvider(t *testing.T) {
	svc := &Service{} // no llmProvider
	var events []rag.QAEvent
	cb := func(e rag.QAEvent) { events = append(events, e) }

	err := svc.askQuestionCypherOnlyStream(context.Background(), uuid.New(), "q?", nil, cb)
	if err == nil {
		t.Fatal("expected error when llmProvider is not configured")
	}
	// No SSE should have been emitted on the precondition-failure path.
	if len(events) != 0 {
		t.Fatalf("expected no events on gated path, got %+v", events)
	}
}
