package agent

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/google/uuid"
)

// askSessionOptions reads back the options map persisted into the session's
// Input JSON ({query, options}). The session is created synchronously inside
// RunAskWithContext before the async loop runs, so a GetSession right after
// returning is race-free for the Input field.
func askSessionOptions(t *testing.T, store *SessionStore, sessionID uuid.UUID) map[string]any {
	t.Helper()
	sess, err := store.GetSession(sessionID)
	if err != nil {
		t.Fatalf("GetSession: %v", err)
	}
	var input struct {
		Query   string         `json:"query"`
		Options map[string]any `json:"options"`
	}
	if err := json.Unmarshal([]byte(sess.Input), &input); err != nil {
		t.Fatalf("unmarshal session input: %v", err)
	}
	return input.Options
}

// TestRunAsk_RealConversationID_EnablesMemoryKey asserts a real per-thread UUID
// (the frontend client-mints one, mirroring Draw) is plumbed into the session
// options as conversation_id — the key the unified loop's beginConversationMemory
// gates cross-turn memory on (ADR 0016 §五).
func TestRunAsk_RealConversationID_EnablesMemoryKey(t *testing.T) {
	llm := &integrationChatLLM{}
	engine, store := newIntegrationEngine(t, llm, 50)

	projectID, userID := uuid.New(), uuid.New()
	convID := uuid.New()

	sessionID, err := engine.RunAskWithContext(context.Background(), projectID, userID, "记住这个上下文", nil, nil, convID, nil)
	if err != nil {
		t.Fatalf("RunAskWithContext: %v", err)
	}

	opts := askSessionOptions(t, store, sessionID)
	if got := opts["conversation_id"]; got != convID.String() {
		t.Errorf("conversation_id: got %v, want %s", got, convID.String())
	}
	if opts["surface"] != "ask" {
		t.Errorf("surface: got %v, want ask", opts["surface"])
	}
	if opts["entity_id"] != projectID.String() {
		t.Errorf("entity_id: got %v, want %s", opts["entity_id"], projectID.String())
	}
}

// TestRunAsk_NilConversationID_StaysSingleTurn asserts that without a real
// conversation id (uuid.Nil — old callers / old frontend that don't send one)
// no conversation_id is written, so the loop stays single-turn (zero regression).
func TestRunAsk_NilConversationID_StaysSingleTurn(t *testing.T) {
	llm := &integrationChatLLM{}
	engine, store := newIntegrationEngine(t, llm, 50)

	projectID, userID := uuid.New(), uuid.New()

	// Both the legacy RunAsk shim and RunAskWithContext with uuid.Nil must omit it.
	sessionID, err := engine.RunAsk(context.Background(), projectID, userID, "单轮问题", nil)
	if err != nil {
		t.Fatalf("RunAsk: %v", err)
	}
	opts := askSessionOptions(t, store, sessionID)
	if _, ok := opts["conversation_id"]; ok {
		t.Errorf("RunAsk must NOT set conversation_id (single-turn), got %v", opts["conversation_id"])
	}
	if opts["surface"] != "ask" {
		t.Errorf("surface: got %v, want ask", opts["surface"])
	}

	sessionID2, err := engine.RunAskWithContext(context.Background(), projectID, userID, "单轮问题", nil, nil, uuid.Nil, nil)
	if err != nil {
		t.Fatalf("RunAskWithContext: %v", err)
	}
	opts2 := askSessionOptions(t, store, sessionID2)
	if _, ok := opts2["conversation_id"]; ok {
		t.Errorf("uuid.Nil must NOT set conversation_id (single-turn), got %v", opts2["conversation_id"])
	}
}
