package agent

import (
	"context"
	"fmt"
	"sync"

	"github.com/google/uuid"
)

// AgentStatus represents the state of a sub-agent.
type SubAgentStatus string

const (
	SubAgentStatusIdle    SubAgentStatus = "idle"
	SubAgentStatusRunning SubAgentStatus = "running"
	SubAgentStatusDone    SubAgentStatus = "done"
	SubAgentStatusFailed  SubAgentStatus = "failed"
)

// SubAgent represents a child agent spawned for a sub-task.
// Each sub-agent has its own independent message history and tool set.
type SubAgent struct {
	ID        uuid.UUID
	ParentID  uuid.UUID // Parent agent/session ID
	SessionID uuid.UUID // This agent's session
	Prompt    string    // Task description
	Status    SubAgentStatus
	Result    string
	Error     string

	registry *ToolRegistry
}

// SpawnOptions configures how a child agent is created.
type SpawnOptions struct {
	Prompt       string   // Task for the child agent
	AllowedTools []string // Tool filter (empty = all tools)
	MaxSteps     int      // Step limit for child (0 = use parent config)
}

// SpawnChild creates and runs a child agent synchronously.
// The child agent gets an independent message history and optionally filtered tools.
func (e *Engine) SpawnChild(ctx context.Context, parentSessionID uuid.UUID, projectID string, opts SpawnOptions) (*SubAgent, error) {
	// Create child session
	parentSession, err := e.store.GetSession(parentSessionID)
	if err != nil {
		return nil, fmt.Errorf("load parent session: %w", err)
	}

	childSession, err := e.store.CreateSession(
		parentSession.ProjectID,
		parentSession.UserID,
		"ask",
		"sub-agent",
		fmt.Sprintf(`{"prompt":%q,"parent_session_id":%q}`, opts.Prompt, parentSessionID),
	)
	if err != nil {
		return nil, fmt.Errorf("create child session: %w", err)
	}

	// Filter tools if needed
	childRegistry := e.loop.registry
	if len(opts.AllowedTools) > 0 {
		childRegistry = childRegistry.Filter(opts.AllowedTools)
	}

	maxSteps := opts.MaxSteps
	if maxSteps <= 0 {
		maxSteps = 10 // Default child step limit
	}

	child := &SubAgent{
		ID:        uuid.New(),
		ParentID:  parentSessionID,
		SessionID: childSession.ID,
		Prompt:    opts.Prompt,
		Status:    SubAgentStatusIdle,
		registry:  childRegistry,
	}

	// Emit spawn event
	e.events.emit(parentSessionID, Event{Type: "agent_spawn", Data: map[string]any{
		"child_id":  child.ID.String(),
		"parent_id": parentSessionID.String(),
		"prompt":    opts.Prompt,
	}})

	// Run child loop synchronously
	child.Status = SubAgentStatusRunning
	ctx, release, err := e.bindSessionRun(ctx, childSession.ID)
	if err != nil {
		return nil, err
	}
	defer release()
	if err := e.store.SetRunning(childSession.ID); err != nil {
		emitStoredTerminal(e.store, e.events, childSession.ID)
		return nil, err
	}

	childCfg := e.cfg
	childCfg.MaxSteps = maxSteps

	// Resolve provider from registry (inherits parent's component binding)
	childLLM := e.loop.llm
	childModel := e.loop.model
	if e.registry != nil {
		if entry, err := e.registry.ForComponent(ComponentLoop); err == nil {
			childLLM = entry.Provider
			childModel = entry.Model
		}
	}
	childLoop := NewAgentLoop(
		childLLM, childModel,
		childRegistry, e.executor,
		e.store, e.events, e.contextMgr, childCfg,
	)
	e.inheritLoopRuntime(childLoop)

	childLoop.RunFreeForm(ctx, childSession.ID, projectID, opts.Prompt, subAgentRunOptions(parentSession.UserID, child.ID))

	// Read result
	resultSession, err := e.store.GetSession(childSession.ID)
	if err == nil {
		child.Result = resultSession.Result
		if resultSession.Status == "success" {
			child.Status = SubAgentStatusDone
		} else {
			child.Status = SubAgentStatusFailed
			child.Error = resultSession.ErrorMsg
		}
	} else {
		child.Status = SubAgentStatusFailed
		child.Error = err.Error()
	}

	// Emit done event
	e.events.emit(parentSessionID, Event{Type: "agent_done", Data: map[string]any{
		"agent_id": child.ID.String(),
		"result":   truncate(child.Result, 2000),
		"status":   string(child.Status),
	}})

	return child, nil
}

func (e *Engine) inheritLoopRuntime(child *AgentLoop) {
	if e == nil || e.loop == nil || child == nil {
		return
	}
	child.featureFlags = e.loop.featureFlags
	child.hookMgr = e.loop.hookMgr
	child.memoryStore = e.loop.memoryStore
	child.safetyClassifier = e.loop.safetyClassifier
	child.permissionStore = e.loop.permissionStore
	child.providerRegistry = e.loop.providerRegistry
	child.blockProjectScopedFallback = e.loop.blockProjectScopedFallback
	if e.loop.dispatcher != nil && child.dispatcher != nil {
		child.dispatcher.middlewares = append([]ToolMiddleware(nil), e.loop.dispatcher.middlewares...)
	}
}

func subAgentRunOptions(userID, agentID uuid.UUID) map[string]string {
	return map[string]string{
		"surface":      "subagent",
		"user_id":      userID.String(),
		"agent_id":     agentID.String(),
		"is_sidechain": "true",
	}
}

// TaskBoard is a shared task board for inter-agent communication.
type TaskBoard struct {
	mu    sync.RWMutex
	tasks map[uuid.UUID]*AgentTask
}

// AgentTask represents a task on the shared board.
type AgentTask struct {
	ID          uuid.UUID  `json:"id"`
	Description string     `json:"description"`
	AssignedTo  *uuid.UUID `json:"assigned_to,omitempty"`
	Status      string     `json:"status"` // "pending", "in_progress", "done", "failed"
	Result      string     `json:"result,omitempty"`
}

// NewTaskBoard creates an empty task board.
func NewTaskBoard() *TaskBoard {
	return &TaskBoard{tasks: make(map[uuid.UUID]*AgentTask)}
}

// AddTask creates a new task on the board.
func (tb *TaskBoard) AddTask(description string) uuid.UUID {
	tb.mu.Lock()
	defer tb.mu.Unlock()

	id := uuid.New()
	tb.tasks[id] = &AgentTask{
		ID:          id,
		Description: description,
		Status:      "pending",
	}
	return id
}

// GetTask returns a task by ID.
func (tb *TaskBoard) GetTask(id uuid.UUID) (*AgentTask, bool) {
	tb.mu.RLock()
	defer tb.mu.RUnlock()
	task, ok := tb.tasks[id]
	return task, ok
}

// UpdateTask updates a task's status and result.
func (tb *TaskBoard) UpdateTask(id uuid.UUID, status, result string) error {
	tb.mu.Lock()
	defer tb.mu.Unlock()

	task, ok := tb.tasks[id]
	if !ok {
		return fmt.Errorf("task not found: %s", id)
	}
	task.Status = status
	task.Result = result
	return nil
}

// ListTasks returns all tasks on the board.
func (tb *TaskBoard) ListTasks() []*AgentTask {
	tb.mu.RLock()
	defer tb.mu.RUnlock()

	tasks := make([]*AgentTask, 0, len(tb.tasks))
	for _, t := range tb.tasks {
		tasks = append(tasks, t)
	}
	return tasks
}
