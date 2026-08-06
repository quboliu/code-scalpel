package agent

import (
	"context"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestEngineOwnedSessionAccess(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)
	engine := &Engine{store: store}
	owner := uuid.New()
	other := uuid.New()
	projectID := uuid.New()

	session, err := store.CreateSession(&projectID, owner, "cody", "", "{}")
	if err != nil {
		t.Fatalf("create session: %v", err)
	}
	if err := store.RecordStep(session.ID, models.AgentStep{StepNumber: 1, StepType: "act", Status: "success"}); err != nil {
		t.Fatalf("record step: %v", err)
	}

	if _, err := engine.GetOwnedSession(owner, session.ID); err != nil {
		t.Fatalf("owner should read session: %v", err)
	}
	if _, err := engine.GetOwnedSteps(owner, session.ID); err != nil {
		t.Fatalf("owner should read steps: %v", err)
	}
	if _, err := engine.GetOwnedSession(other, session.ID); err == nil {
		t.Fatal("expected other user to be denied")
	}
	if _, err := engine.GetOwnedSteps(other, session.ID); err == nil {
		t.Fatal("expected other user steps to be denied")
	}
	if err := engine.CancelOwnedSession(other, session.ID); err == nil {
		t.Fatal("expected other user cancel to be denied")
	}
}

func TestEngineListOwnedSessionsFiltersUser(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)
	engine := &Engine{store: store}
	owner := uuid.New()
	other := uuid.New()
	projectID := uuid.New()

	if _, err := store.CreateSession(&projectID, owner, "analyze", "", "{}"); err != nil {
		t.Fatalf("create owner session: %v", err)
	}
	if _, err := store.CreateSession(&projectID, other, "analyze", "", "{}"); err != nil {
		t.Fatalf("create other session: %v", err)
	}

	sessions, err := engine.ListOwnedSessions(projectID, owner, 20)
	if err != nil {
		t.Fatalf("list owned sessions: %v", err)
	}
	if len(sessions) != 1 || sessions[0].UserID != owner {
		t.Fatalf("sessions = %+v, want exactly owner's session", sessions)
	}
}

func TestAgentLoopBlocksProjectScopedLegacyFallbackWhenEnabled(t *testing.T) {
	loop := &AgentLoop{
		executor:                   &mockExecutor{results: map[string]string{"legacy_project_tool": `{"ok":true}`}},
		blockProjectScopedFallback: true,
	}

	if _, _, err := loop.dispatchTool(context.Background(), "legacy_project_tool", `{"project_id":"`+uuid.NewString()+`"}`); err == nil {
		t.Fatal("expected project-scoped legacy fallback to be denied")
	}
	if _, _, err := loop.dispatchTool(context.Background(), "legacy_global_tool", `{"query":"status"}`); err != nil {
		t.Fatalf("global legacy fallback should still work: %v", err)
	}
}
