package agent

import (
	"context"
	"errors"
	"fmt"
	"log/slog"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type activeSessionRun struct {
	cancel context.CancelFunc
}

// bindSessionRun registers before the pending->running CAS. Cancellation that
// wins before registration is caught by that CAS; cancellation afterwards can
// interrupt this process's provider/tool context. It is not a distributed lease.
func (e *Engine) bindSessionRun(parent context.Context, id uuid.UUID) (context.Context, func(), error) {
	ctx, cancel := context.WithCancel(parent)
	run := &activeSessionRun{cancel: cancel}
	if _, exists := e.activeRuns.LoadOrStore(id, run); exists {
		cancel()
		return nil, nil, fmt.Errorf("session %s already executing in this process", id)
	}
	return ctx, func() {
		e.activeRuns.CompareAndDelete(id, run)
		cancel()
	}, nil
}

// emitStoredTerminal never invents a terminal outcome after a failed write.
// A canceled run may be noticed by a different process at its next checkpoint;
// re-reading here also lets that process notify its local subscribers correctly.
func emitStoredTerminal(store *SessionStore, events *broadcaster, id uuid.UUID) string {
	session, err := store.GetSession(id)
	if err != nil {
		slog.Error("agent: cannot read terminal state", "session_id", id, "error", err)
		return "unknown"
	}
	status := string(session.Status)
	if events == nil {
		return status
	}
	data := SessionDoneData{Status: status, Result: session.Result, ErrorMsg: session.ErrorMsg}
	switch session.Status {
	case models.AgentStatusSuccess, models.AgentStatusCancelled:
		events.emit(id, Event{Type: "session_done", Data: data})
	case models.AgentStatusFailed:
		events.emit(id, Event{Type: "error", Data: data})
	}
	return status
}

func finishSession(store *SessionStore, events *broadcaster, id uuid.UUID, status models.AgentStatus, message string, steps int) string {
	var err error
	switch status {
	case models.AgentStatusSuccess:
		err = store.SetSuccess(id, message, steps)
	case models.AgentStatusFailed:
		err = store.SetFailed(id, message, steps)
	case models.AgentStatusCancelled:
		err = store.SetCancelled(id)
	default:
		return "unknown"
	}
	if err != nil && !errors.Is(err, ErrSessionTransition) {
		slog.Error("agent: cannot persist terminal state", "session_id", id, "requested_status", status, "error", err)
		return "unknown"
	}
	return emitStoredTerminal(store, events, id)
}

// stopSessionIfNeeded is a checkpoint, not a guarantee that an external action
// cannot race with cancellation. External side effects still require idempotency.
func stopSessionIfNeeded(ctx context.Context, store *SessionStore, events *broadcaster, id uuid.UUID, steps int) bool {
	canceled, err := store.IsCancelled(id)
	if err != nil {
		finishSession(store, events, id, models.AgentStatusFailed, "cannot read cancellation state: "+err.Error(), steps)
		return true
	}
	if canceled {
		emitStoredTerminal(store, events, id)
		return true
	}
	if err := ctx.Err(); err != nil {
		if errors.Is(err, context.Canceled) {
			finishSession(store, events, id, models.AgentStatusCancelled, "", steps)
		} else {
			finishSession(store, events, id, models.AgentStatusFailed, "execution timed out", steps)
		}
		return true
	}
	return false
}
