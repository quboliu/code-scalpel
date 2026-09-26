package agent

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"
)

// SubAgentMode defines how a child agent runs.
type SubAgentMode string

const (
	SubAgentModeSync       SubAgentMode = "sync"       // block until done (existing behavior)
	SubAgentModeBackground SubAgentMode = "background" // run async, notify on completion
)

// ExtendedSpawnOptions extends SpawnOptions with mode selection.
type ExtendedSpawnOptions struct {
	SpawnOptions
	Mode SubAgentMode // defaults to sync
}

// SpawnBackground starts a child agent in the background and returns immediately.
// The parent session receives an "agent_done" event when the child finishes.
func (e *Engine) SpawnBackground(ctx context.Context, parentSessionID uuid.UUID, projectID string, opts SpawnOptions) (uuid.UUID, error) {
	parentSession, err := e.store.GetSession(parentSessionID)
	if err != nil {
		return uuid.Nil, fmt.Errorf("load parent session: %w", err)
	}

	childSession, err := e.store.CreateSession(
		parentSession.ProjectID,
		parentSession.UserID,
		"ask",
		"background-agent",
		fmt.Sprintf(`{"prompt":%q,"parent_session_id":%q}`, opts.Prompt, parentSessionID),
	)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create background session: %w", err)
	}

	// Emit spawn event
	e.events.emit(parentSessionID, Event{Type: "agent_spawn", Data: map[string]any{
		"child_session_id": childSession.ID.String(),
		"parent_id":        parentSessionID.String(),
		"prompt":           opts.Prompt,
		"mode":             "background",
	}})

	maxSteps := opts.MaxSteps
	if maxSteps <= 0 {
		maxSteps = 10
	}

	// Filter tools if needed
	childRegistry := e.loop.registry
	if len(opts.AllowedTools) > 0 {
		childRegistry = childRegistry.Filter(opts.AllowedTools)
	}

	// Run in background goroutine
	go func() {
		childCtx, cancel := context.WithTimeout(context.Background(), e.cfg.MaxTimeout)
		defer cancel()
		childCtx, release, err := e.bindSessionRun(childCtx, childSession.ID)
		if err != nil {
			slog.Error("agent: cannot bind child run", "session_id", childSession.ID, "error", err)
			return
		}
		defer release()

		childCfg := e.cfg
		childCfg.MaxSteps = maxSteps

		childLoop := NewAgentLoop(
			e.loop.llm, e.loop.model,
			childRegistry, e.executor,
			e.store, e.events, e.contextMgr, childCfg,
		)
		e.inheritLoopRuntime(childLoop)

		if err := e.store.SetRunning(childSession.ID); err == nil {
			childLoop.RunFreeForm(childCtx, childSession.ID, projectID, opts.Prompt, subAgentRunOptions(parentSession.UserID, childSession.ID))
		} else {
			emitStoredTerminal(e.store, e.events, childSession.ID)
		}

		// Read result and notify parent
		resultSession, err := e.store.GetSession(childSession.ID)
		status := "failed"
		result := ""
		errMsg := ""
		if err == nil {
			status = string(resultSession.Status)
			result = resultSession.Result
			errMsg = resultSession.ErrorMsg
		}

		e.events.emit(parentSessionID, Event{Type: "agent_done", Data: map[string]any{
			"child_session_id": childSession.ID.String(),
			"status":           status,
			"result":           truncate(result, 2000),
			"error":            errMsg,
		}})

		slog.Info("agent: background child completed",
			"parent_session_id", parentSessionID,
			"child_session_id", childSession.ID,
			"status", status,
			"duration", time.Since(childSession.CreatedAt),
		)
	}()

	return childSession.ID, nil
}
