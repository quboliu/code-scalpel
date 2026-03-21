package agent

import (
	"context"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Engine is the ReAct-based analysis engine.
type Engine struct {
	planner     *Planner
	executor    ToolExecutor
	synthesizer *Synthesizer
	store       *SessionStore
	cfg         config.AgentConfig
	events      *broadcaster
}

// NewEngine creates an engine with all components wired.
func NewEngine(llm CompletionProvider, model string, executor ToolExecutor, store *SessionStore, cfg config.AgentConfig) *Engine {
	return &Engine{
		planner:     NewPlanner(llm, model),
		executor:    executor,
		synthesizer: NewSynthesizer(llm, model),
		store:       store,
		cfg:         cfg,
		events:      newBroadcaster(),
	}
}

// SubscribeSession returns a channel that receives real-time events for a session.
// Caller must call UnsubscribeSession when done.
func (e *Engine) SubscribeSession(sessionID uuid.UUID) chan Event {
	return e.events.Subscribe(sessionID)
}

// UnsubscribeSession removes a subscriber.
func (e *Engine) UnsubscribeSession(sessionID uuid.UUID, ch chan Event) {
	e.events.Unsubscribe(sessionID, ch)
}

// ListSessions returns recent sessions for a project.
func (e *Engine) ListSessions(projectID uuid.UUID, limit int) ([]SessionResult, error) {
	sessions, err := e.store.ListSessions(projectID, limit)
	if err != nil {
		return nil, err
	}
	results := make([]SessionResult, len(sessions))
	for i, s := range sessions {
		results[i] = SessionResult{
			ID:          s.ID,
			ProjectID:   s.ProjectID,
			TaskType:    s.TaskType,
			Strategy:    s.Strategy,
			Status:      string(s.Status),
			StepCount:   s.StepCount,
			Result:      s.Result,
			ErrorMsg:    s.ErrorMsg,
			CreatedAt:   s.CreatedAt,
			CompletedAt: s.CompletedAt,
		}
	}
	return results, nil
}

// RunAnalyze starts a strategy-based analysis session and runs it asynchronously.
// Returns the session ID immediately.
func (e *Engine) RunAnalyze(ctx context.Context, projectID, userID uuid.UUID, strategy string, options map[string]string) (uuid.UUID, error) {
	strat, err := GetStrategy(strategy)
	if err != nil {
		return uuid.Nil, err
	}

	inputJSON := marshalJSON(map[string]any{
		"strategy": strategy,
		"options":  options,
	})

	session, err := e.store.CreateSession(projectID, userID, "analyze", strategy, inputJSON)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create session: %w", err)
	}

	// Run asynchronously
	go e.executeStrategy(context.Background(), session.ID, projectID.String(), strat, options)

	return session.ID, nil
}

// RunAsk starts a free-form question session and runs it asynchronously.
func (e *Engine) RunAsk(ctx context.Context, projectID, userID uuid.UUID, query string, options map[string]string) (uuid.UUID, error) {
	inputJSON := marshalJSON(map[string]any{
		"query":   query,
		"options": options,
	})

	session, err := e.store.CreateSession(projectID, userID, "ask", "free", inputJSON)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create session: %w", err)
	}

	go e.executeFreeForm(context.Background(), session.ID, projectID.String(), query, options)

	return session.ID, nil
}

// CancelSession cancels a running or pending session.
func (e *Engine) CancelSession(sessionID uuid.UUID) error {
	return e.store.SetCancelled(sessionID)
}

// GetSession returns a session by ID.
func (e *Engine) GetSession(sessionID uuid.UUID) (*SessionResult, error) {
	s, err := e.store.GetSession(sessionID)
	if err != nil {
		return nil, err
	}
	return &SessionResult{
		ID:          s.ID,
		ProjectID:   s.ProjectID,
		TaskType:    s.TaskType,
		Strategy:    s.Strategy,
		Status:      string(s.Status),
		StepCount:   s.StepCount,
		Result:      s.Result,
		ErrorMsg:    s.ErrorMsg,
		CreatedAt:   s.CreatedAt,
		CompletedAt: s.CompletedAt,
	}, nil
}

// GetSteps returns all steps for a session.
func (e *Engine) GetSteps(sessionID uuid.UUID) ([]StepResult, error) {
	steps, err := e.store.GetSteps(sessionID)
	if err != nil {
		return nil, err
	}
	results := make([]StepResult, len(steps))
	for i, s := range steps {
		results[i] = StepResult{
			StepNumber: s.StepNumber,
			StepType:   s.StepType,
			ToolName:   s.ToolName,
			ToolInput:  s.ToolInput,
			ToolOutput: s.ToolOutput,
			Reasoning:  s.Reasoning,
			DurationMs: s.DurationMs,
			Status:     s.Status,
		}
	}
	return results, nil
}

// executeStrategy runs a predefined strategy analysis.
func (e *Engine) executeStrategy(ctx context.Context, sessionID uuid.UUID, projectID string, strat *Strategy, options map[string]string) {
	ctx, cancel := context.WithTimeout(ctx, e.cfg.MaxTimeout)
	defer cancel()

	// Recover from panics to prevent sessions stuck at "running" forever.
	defer func() {
		if r := recover(); r != nil {
			slog.Error("agent: panic in executeStrategy", "session_id", sessionID, "panic", r)
			_ = e.store.SetFailed(sessionID, fmt.Sprintf("internal error (panic): %v", r), 0)
			e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: fmt.Sprintf("internal error: %v", r)}})
		}
	}()

	if err := e.store.SetRunning(sessionID); err != nil {
		slog.Error("agent: failed to set session running", "session_id", sessionID, "error", err)
		_ = e.store.SetFailed(sessionID, fmt.Sprintf("failed to start: %v", err), 0)
		return
	}

	var history []stepRecord
	stepNum := 0

	// Execute predefined strategy steps
	for _, planned := range strat.Steps {
		// Check context timeout before each step.
		if ctx.Err() != nil {
			_ = e.store.SetFailed(sessionID, fmt.Sprintf("timed out after %d steps", stepNum), stepNum)
			e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: "execution timed out"}})
			return
		}

		stepNum++
		if cancelled, _ := e.store.IsCancelled(sessionID); cancelled {
			_ = e.store.SetFailed(sessionID, "cancelled by user", stepNum-1)
			return
		}

		// Replace project_id placeholder
		args := strings.ReplaceAll(planned.ArgsTemplate, "{{project_id}}", projectID)

		record := e.executeToolStep(ctx, sessionID, stepNum, planned.ToolName, args, planned.Description)
		history = append(history, record)
	}

	// Check context again before synthesis.
	if ctx.Err() != nil {
		_ = e.store.SetFailed(sessionID, fmt.Sprintf("timed out before synthesis after %d steps", stepNum), stepNum)
		e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: "execution timed out"}})
		return
	}

	// Synthesize final report
	report, err := e.synthesizer.Synthesize(ctx, strat.Description, history, strat.SynthesisPrompt)
	if err != nil {
		slog.Error("agent: synthesis failed", "session_id", sessionID, "error", err)
		_ = e.store.SetFailed(sessionID, fmt.Sprintf("synthesis failed: %v", err), stepNum)
		e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
		return
	}

	if err := e.store.SetSuccess(sessionID, report, stepNum); err != nil {
		slog.Error("agent: failed to save success", "session_id", sessionID, "error", err)
	}
	e.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: report}})
}

// executeFreeForm runs a free-form ReAct loop.
func (e *Engine) executeFreeForm(ctx context.Context, sessionID uuid.UUID, projectID string, query string, options map[string]string) {
	ctx, cancel := context.WithTimeout(ctx, e.cfg.MaxTimeout)
	defer cancel()

	// Recover from panics to prevent sessions stuck at "running" forever.
	defer func() {
		if r := recover(); r != nil {
			slog.Error("agent: panic in executeFreeForm", "session_id", sessionID, "panic", r)
			_ = e.store.SetFailed(sessionID, fmt.Sprintf("internal error (panic): %v", r), 0)
			e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: fmt.Sprintf("internal error: %v", r)}})
		}
	}()

	if err := e.store.SetRunning(sessionID); err != nil {
		slog.Error("agent: failed to set session running", "session_id", sessionID, "error", err)
		_ = e.store.SetFailed(sessionID, fmt.Sprintf("failed to start: %v", err), 0)
		return
	}

	maxSteps := e.cfg.MaxSteps
	var history []stepRecord
	availableTools := e.executor.ListToolInfos()
	stepNum := 0

	for round := 0; round < maxSteps; round++ {
		if cancelled, _ := e.store.IsCancelled(sessionID); cancelled {
			_ = e.store.SetFailed(sessionID, "cancelled by user", stepNum)
			return
		}

		if ctx.Err() != nil {
			_ = e.store.SetFailed(sessionID, "execution timed out", stepNum)
			e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: "execution timed out"}})
			return
		}

		// Ask planner for next action
		action, err := e.planner.PlanNext(ctx, projectID, query, history, availableTools, maxSteps)
		if err != nil {
			slog.Error("agent: planner failed", "session_id", sessionID, "round", round, "error", err)
			_ = e.store.SetFailed(sessionID, fmt.Sprintf("planner failed at round %d: %v", round, err), stepNum)
			return
		}

		// Record reasoning step
		stepNum++
		_ = e.store.RecordStep(sessionID, models.AgentStep{
			StepNumber: stepNum,
			StepType:   "reason",
			Reasoning:  action.Reasoning,
			Status:     "success",
		})

		if action.Done {
			// Synthesize final report
			report, err := e.synthesizer.Synthesize(ctx, query, history, "")
			if err != nil {
				_ = e.store.SetFailed(sessionID, fmt.Sprintf("synthesis failed: %v", err), stepNum)
				e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
				return
			}
			_ = e.store.SetSuccess(sessionID, report, stepNum)
			e.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: report}})
			return
		}

		// Execute tool
		stepNum++
		argsJSON := string(action.ToolArgs)
		record := e.executeToolStep(ctx, sessionID, stepNum, action.ToolName, argsJSON, action.Reasoning)
		history = append(history, record)
	}

	// Max rounds reached — synthesize with what we have
	report, err := e.synthesizer.Synthesize(ctx, query, history, "")
	if err != nil {
		_ = e.store.SetFailed(sessionID, fmt.Sprintf("synthesis failed after max steps: %v", err), stepNum)
		e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
		return
	}
	_ = e.store.SetSuccess(sessionID, report, stepNum)
	e.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: report}})
}

// executeToolStep runs a single tool and records the step.
func (e *Engine) executeToolStep(ctx context.Context, sessionID uuid.UUID, stepNum int, toolName, argsJSON, reasoning string) stepRecord {
	// Emit step_start event
	e.events.emit(sessionID, Event{Type: "step_start", Data: StepStartData{
		StepNumber: stepNum,
		StepType:   "act",
		ToolName:   toolName,
		Reasoning:  reasoning,
	}})

	stepCtx, stepCancel := context.WithTimeout(ctx, e.cfg.StepTimeout)
	defer stepCancel()

	start := time.Now()
	output, err := e.executor.Execute(stepCtx, toolName, argsJSON)

	// Retry once on transient errors (timeout, connection issues)
	if err != nil && isTransientError(err) {
		slog.Warn("agent: transient tool error, retrying once", "tool", toolName, "error", err)
		retryCtx, retryCancel := context.WithTimeout(ctx, e.cfg.StepTimeout)
		output, err = e.executor.Execute(retryCtx, toolName, argsJSON)
		retryCancel()
	}

	duration := time.Since(start)

	record := stepRecord{
		Number:   stepNum,
		ToolName: toolName,
	}

	step := models.AgentStep{
		StepNumber: stepNum,
		StepType:   "act",
		ToolName:   toolName,
		ToolInput:  argsJSON,
		Reasoning:  reasoning,
		DurationMs: int(duration.Milliseconds()),
	}

	if err != nil {
		record.Status = "failed"
		record.Error = err.Error()
		step.Status = "failed"
		step.ToolOutput = fmt.Sprintf(`{"error":"%s"}`, truncate(err.Error(), 500))
	} else {
		record.Status = "success"
		record.Output = output
		step.Status = "success"
		step.ToolOutput = output
	}

	if recordErr := e.store.RecordStep(sessionID, step); recordErr != nil {
		slog.Error("agent: failed to record step", "session_id", sessionID, "step", stepNum, "error", recordErr)
	}

	// Emit step_complete event
	e.events.emit(sessionID, Event{Type: "step_complete", Data: StepCompleteData{
		StepNumber: stepNum,
		StepType:   "act",
		ToolName:   toolName,
		Status:     record.Status,
		DurationMs: int(duration.Milliseconds()),
		Output:     truncate(record.Output, 2000),
	}})

	return record
}

// isTransientError returns true if the error is likely temporary and worth retrying.
func isTransientError(err error) bool {
	msg := err.Error()
	return strings.Contains(msg, "timeout") ||
		strings.Contains(msg, "deadline") ||
		strings.Contains(msg, "connection") ||
		strings.Contains(msg, "EOF") ||
		strings.Contains(msg, "reset by peer")
}
