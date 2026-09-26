package agent

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// cancellingEndTurnProducer simulates the completion-vs-cancel race at the
// narrowest native-loop seam: the persisted cancellation wins before the
// producer hands back an otherwise successful end_turn.
type cancellingEndTurnProducer struct {
	store *SessionStore
}

func (p *cancellingEndTurnProducer) Produce(_ context.Context, sessionID uuid.UUID, _ ChatCompletionRequest) (roundResult, error) {
	if err := p.store.SetCancelled(sessionID); err != nil {
		return roundResult{}, err
	}
	return roundResult{
		Content:    []ContentBlock{{Type: "text", Text: "must not win"}},
		StopReason: StopReasonEndTurn,
	}, nil
}

// blockingLifecycleLLM makes Engine.RunAsk observably enter its provider call.
// release is only test cleanup for the old implementation, which has no
// same-process cancellation handle and would otherwise leave a blocked goroutine.
type blockingLifecycleLLM struct {
	started  chan struct{}
	canceled chan struct{}
	release  chan struct{}
}

func (p *blockingLifecycleLLM) Name() string    { return "blocking-lifecycle" }
func (p *blockingLifecycleLLM) Available() bool { return true }
func (p *blockingLifecycleLLM) SupportsToolUse() bool {
	return true
}
func (p *blockingLifecycleLLM) Complete(ctx context.Context, _ CompletionRequest) (*CompletionResult, error) {
	<-ctx.Done()
	return nil, ctx.Err()
}
func (p *blockingLifecycleLLM) ChatComplete(ctx context.Context, _ ChatCompletionRequest) (*ChatCompletionResult, error) {
	select {
	case p.started <- struct{}{}:
	default:
	}
	select {
	case <-ctx.Done():
		select {
		case p.canceled <- struct{}{}:
		default:
		}
		return nil, ctx.Err()
	case <-p.release:
		return &ChatCompletionResult{
			Content:    []ContentBlock{{Type: "text", Text: "released by test cleanup"}},
			StopReason: StopReasonEndTurn,
		}, nil
	}
}

func TestSessionStore_CancelledCannotBeOverwritten(t *testing.T) {
	store := newTestSessionStore(t)
	session := createTestSession(t, store)

	if err := store.SetCancelled(session.ID); err != nil {
		t.Fatalf("SetCancelled: %v", err)
	}

	for _, transition := range []struct {
		name string
		call func() error
	}{
		{name: "running", call: func() error { return store.SetRunning(session.ID) }},
		{name: "success", call: func() error { return store.SetSuccess(session.ID, "late success", 1) }},
		{name: "failed", call: func() error { return store.SetFailed(session.ID, "late failure", 1) }},
	} {
		t.Run(transition.name, func(t *testing.T) {
			if err := transition.call(); err == nil {
				t.Fatalf("%s after cancellation = nil; rejected transition must return an error", transition.name)
			}
			got, err := store.GetSession(session.ID)
			if err != nil {
				t.Fatalf("GetSession: %v", err)
			}
			if got.Status != models.AgentStatusCancelled {
				t.Fatalf("status after rejected %s = %q, want canceled", transition.name, got.Status)
			}
		})
	}
}

func TestSessionStore_CancelAfterSuccessIsIdempotentNoOp(t *testing.T) {
	store := newTestSessionStore(t)
	session := createTestSession(t, store)
	if err := store.SetRunning(session.ID); err != nil {
		t.Fatalf("SetRunning: %v", err)
	}
	if err := store.SetSuccess(session.ID, "finished", 1); err != nil {
		t.Fatalf("SetSuccess: %v", err)
	}
	if err := store.SetCancelled(session.ID); err != nil {
		t.Fatalf("SetCancelled after success must be idempotent: %v", err)
	}

	got, err := store.GetSession(session.ID)
	if err != nil {
		t.Fatalf("GetSession: %v", err)
	}
	if got.Status != models.AgentStatusSuccess || got.Result != "finished" {
		t.Fatalf("cancel after success changed terminal session to %q/%q", got.Status, got.Result)
	}
}

func TestRunNativeLoop_CancelledDuringProduceCannotAnnounceSuccessOrError(t *testing.T) {
	store := newTestSessionStore(t)
	events := newBroadcaster()
	cfg := config.AgentConfig{MaxSteps: 1, StepTimeout: time.Second, MaxTimeout: time.Second}
	loop := NewAgentLoop(&mockChatLLM{}, "test-model", NewToolRegistry(), &mockExecutor{}, store, events, NewContextManager(0), cfg)
	session := createTestSession(t, store)
	if err := store.SetRunning(session.ID); err != nil {
		t.Fatalf("SetRunning: %v", err)
	}
	ch := events.Subscribe(session.ID)
	defer events.Unsubscribe(session.ID, ch)

	loop.runNativeLoop(context.Background(), &cancellingEndTurnProducer{store: store}, session.ID, session.ProjectID.String(), "q", nil)

	got, err := store.GetSession(session.ID)
	if err != nil {
		t.Fatalf("GetSession: %v", err)
	}
	if got.Status != models.AgentStatusCancelled {
		t.Errorf("completion overwrote cancellation: status = %q, want canceled", got.Status)
	}

	for {
		select {
		case event := <-ch:
			if event.Type == "error" {
				t.Fatalf("cancelled session announced error: %+v", event)
			}
			if event.Type == "session_done" {
				data, ok := event.Data.(SessionDoneData)
				if !ok {
					t.Fatalf("session_done data = %T, want SessionDoneData", event.Data)
				}
				if data.Status != string(models.AgentStatusCancelled) {
					t.Fatalf("cancelled session announced %q, want canceled", data.Status)
				}
			}
		default:
			return
		}
	}
}

func TestEngineCancelSession_CancelsInFlightProviderContext(t *testing.T) {
	store := newTestSessionStore(t)
	provider := &blockingLifecycleLLM{
		started:  make(chan struct{}, 1),
		canceled: make(chan struct{}, 1),
		release:  make(chan struct{}),
	}
	// Cleanup lets the pre-fix implementation leave its provider call without
	// relying on an unbounded blocked goroutine after this intentionally red test.
	defer close(provider.release)

	engine := NewEngine(provider, "test-model", &mockExecutor{}, store, config.AgentConfig{
		MaxSteps:    1,
		StepTimeout: time.Second,
		MaxTimeout:  time.Minute,
	})
	sessionID, err := engine.RunAsk(context.Background(), uuid.New(), uuid.New(), "block until cancelled", nil)
	if err != nil {
		t.Fatalf("RunAsk: %v", err)
	}

	select {
	case <-provider.started:
	case <-time.After(time.Second):
		t.Fatal("provider was not entered before cancellation")
	}
	if err := engine.CancelSession(sessionID); err != nil {
		t.Fatalf("CancelSession: %v", err)
	}

	select {
	case <-provider.canceled:
		// The session-owned context, rather than the HTTP request context, reached
		// the provider.
	case <-time.After(time.Second):
		t.Fatal("CancelSession did not cancel the in-flight provider context")
	}
}
