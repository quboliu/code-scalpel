package agent

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestOrchestratorDecomposeFailurePublishesStoredTerminal(t *testing.T) {
	store := newTestSessionStore(t)
	engine := NewEngine(&errorLLM{}, "test", &mockExecutor{}, store, config.AgentConfig{MaxSteps: 1, MaxTimeout: time.Second})
	orchestrator := NewOrchestrator(engine, &errorLLM{}, "test")
	if _, err := orchestrator.Run(context.Background(), OrchestrateRequest{ProjectID: uuid.New(), UserID: uuid.New(), Goal: "fail safely"}); err == nil {
		t.Fatal("want provider failure")
	}
	var session models.AgentSession
	if err := store.db.Where("task_type = ?", "orchestrate").First(&session).Error; err != nil {
		t.Fatal(err)
	}
	if session.Status != models.AgentStatusFailed {
		t.Fatalf("status=%s", session.Status)
	}
	ch := engine.events.Subscribe(session.ID)
	defer engine.events.Unsubscribe(session.ID, ch)
	select {
	case event := <-ch:
		if event.Type != "error" || event.Data.(SessionDoneData).Status != string(session.Status) {
			t.Fatalf("terminal=%+v", event)
		}
	default:
		t.Fatal("persisted orchestrator failure has no replayable terminal event")
	}
}
