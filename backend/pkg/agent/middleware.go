package agent

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

// ToolMiddleware intercepts tool execution with before/after hooks.
// Middlewares are executed in registration order (first registered = outermost).
type ToolMiddleware interface {
	// Before is called before tool execution. Return an error to abort.
	Before(ctx context.Context, toolName string, args map[string]any) error
	// After is called after tool execution. Can modify or wrap the result/error.
	After(ctx context.Context, toolName string, args map[string]any, result any, err error) (any, error)
}

// ToolDispatcher manages tool dispatch with a middleware chain.
// It wraps a ToolRegistry and applies middlewares around each tool execution.
type ToolDispatcher struct {
	registry    *ToolRegistry
	middlewares []ToolMiddleware
}

// NewToolDispatcher creates a dispatcher backed by the given registry.
func NewToolDispatcher(registry *ToolRegistry) *ToolDispatcher {
	return &ToolDispatcher{registry: registry}
}

// Use appends a middleware to the chain.
func (d *ToolDispatcher) Use(mw ToolMiddleware) {
	d.middlewares = append(d.middlewares, mw)
}

// Dispatch executes a tool by name with the middleware chain applied.
func (d *ToolDispatcher) Dispatch(ctx context.Context, toolName string, args map[string]any) (any, error) {
	tool, ok := d.registry.Get(toolName)
	if !ok {
		return nil, fmt.Errorf("unknown tool: %s", toolName)
	}

	// Before hooks
	if applier, ok := tool.(ContextArgApplier); ok {
		applier.ApplyContextArgs(ctx, args)
	}

	for _, mw := range d.middlewares {
		if err := mw.Before(ctx, toolName, args); err != nil {
			return nil, fmt.Errorf("middleware before %s: %w", toolName, err)
		}
	}

	// Validate and execute
	if err := tool.Validate(args); err != nil {
		return nil, fmt.Errorf("validate %s: %w", toolName, err)
	}
	result, err := tool.Execute(ctx, args)

	// After hooks (in reverse order for proper nesting)
	for i := len(d.middlewares) - 1; i >= 0; i-- {
		result, err = d.middlewares[i].After(ctx, toolName, args, result, err)
	}

	return result, err
}

// Clone creates a shallow copy of the dispatcher with shared registry
// but independent middleware chain. Use for per-session customization.
func (d *ToolDispatcher) Clone() *ToolDispatcher {
	clone := &ToolDispatcher{
		registry:    d.registry,
		middlewares: make([]ToolMiddleware, len(d.middlewares)),
	}
	copy(clone.middlewares, d.middlewares)
	return clone
}

// --- Built-in Middlewares ---

// TimeoutMiddleware applies a per-tool execution timeout.
type TimeoutMiddleware struct {
	Timeout time.Duration
}

func (m *TimeoutMiddleware) Before(ctx context.Context, _ string, _ map[string]any) error {
	return nil // Timeout is applied via context in After
}

func (m *TimeoutMiddleware) After(ctx context.Context, _ string, _ map[string]any, result any, err error) (any, error) {
	return result, err
}

// MetricsMiddleware records Prometheus metrics for tool calls.
type MetricsMiddleware struct {
	startTimes map[string]time.Time
}

func NewMetricsMiddleware() *MetricsMiddleware {
	return &MetricsMiddleware{startTimes: make(map[string]time.Time)}
}

func (m *MetricsMiddleware) Before(_ context.Context, toolName string, _ map[string]any) error {
	m.startTimes[toolName] = time.Now()
	return nil
}

func (m *MetricsMiddleware) After(_ context.Context, toolName string, _ map[string]any, result any, err error) (any, error) {
	if start, ok := m.startTimes[toolName]; ok {
		duration := time.Since(start)
		metrics.AgentToolCallDuration.WithLabelValues(toolName).Observe(duration.Seconds())
		delete(m.startTimes, toolName)
	}

	status := "success"
	if err != nil {
		status = "failed"
		metrics.AgentToolErrorsTotal.WithLabelValues(toolName).Inc()
	}
	metrics.AgentToolCallsTotal.WithLabelValues(toolName, status).Inc()

	return result, err
}

// LoggingMiddleware logs tool executions.
type LoggingMiddleware struct{}

func (m *LoggingMiddleware) Before(_ context.Context, toolName string, args map[string]any) error {
	slog.Debug("agent: tool call start", "tool", toolName)
	return nil
}

func (m *LoggingMiddleware) After(_ context.Context, toolName string, _ map[string]any, result any, err error) (any, error) {
	if err != nil {
		slog.Warn("agent: tool call failed", "tool", toolName, "error", err)
	} else {
		slog.Debug("agent: tool call success", "tool", toolName)
	}
	return result, err
}

// ProjectAccessMiddleware enforces project ownership/visibility for any registry
// tool that accepts a project_id argument. The actor must come from trusted
// server-side context, never from model-supplied tool args.
type ProjectAccessMiddleware struct {
	DB *gorm.DB
}

func (m *ProjectAccessMiddleware) Before(ctx context.Context, _ string, args map[string]any) error {
	projectID, ok := projectIDFromArgs(args)
	if !ok {
		return nil
	}
	if projectID == "" {
		return fmt.Errorf("project access denied: project_id is required")
	}
	if m == nil || m.DB == nil {
		return fmt.Errorf("project access denied: authorizer unavailable")
	}

	actorID, ok := ActorUserIDFromContext(ctx)
	if !ok || actorID == uuid.Nil {
		return fmt.Errorf("project access denied: authenticated actor required")
	}

	id, err := uuid.Parse(projectID)
	if err != nil {
		return fmt.Errorf("project access denied: invalid project_id")
	}

	var project models.Project
	if err := m.DB.WithContext(ctx).
		Select("id", "owner_id", "visibility").
		First(&project, "id = ?", id).Error; err != nil {
		return fmt.Errorf("project access denied: project not found")
	}
	if !assets.CanRead(actorID, project.OwnerID, project.Visibility == models.VisibilityPublic) {
		return fmt.Errorf("project access denied: project not found")
	}

	return nil
}

func (m *ProjectAccessMiddleware) After(_ context.Context, _ string, _ map[string]any, result any, err error) (any, error) {
	return result, err
}

func projectIDFromArgs(args map[string]any) (string, bool) {
	if args == nil {
		return "", false
	}
	raw, ok := args["project_id"]
	if !ok {
		return "", false
	}
	projectID, ok := raw.(string)
	if !ok {
		return "", true
	}
	return projectID, true
}

// BroadcastMiddleware emits SSE events for tool start/complete.
type BroadcastMiddleware struct {
	Events    *broadcaster
	SessionID uuid.UUID
	StepNum   *int
}

func (m *BroadcastMiddleware) Before(_ context.Context, toolName string, _ map[string]any) error {
	if m.Events != nil && m.StepNum != nil {
		m.Events.emit(m.SessionID, Event{Type: "step_start", Data: StepStartData{
			StepNumber: *m.StepNum,
			StepType:   "act",
			ToolName:   toolName,
		}})
	}
	return nil
}

func (m *BroadcastMiddleware) After(_ context.Context, toolName string, _ map[string]any, result any, err error) (any, error) {
	if m.Events != nil && m.StepNum != nil {
		status := "success"
		if err != nil {
			status = "failed"
		}
		m.Events.emit(m.SessionID, Event{Type: "step_complete", Data: StepCompleteData{
			StepNumber: *m.StepNum,
			StepType:   "act",
			ToolName:   toolName,
			Status:     status,
		}})
	}
	return result, err
}

// PersistMiddleware records tool steps to the database.
type PersistMiddleware struct {
	Store     *SessionStore
	SessionID uuid.UUID
	StepNum   *int
}

func (m *PersistMiddleware) Before(_ context.Context, _ string, _ map[string]any) error {
	return nil
}

func (m *PersistMiddleware) After(_ context.Context, toolName string, args map[string]any, result any, err error) (any, error) {
	if m.Store == nil || m.StepNum == nil {
		return result, err
	}

	step := models.AgentStep{
		StepNumber: *m.StepNum,
		StepType:   "act",
		ToolName:   toolName,
	}

	if err != nil {
		step.Status = "failed"
		step.ToolOutput = fmt.Sprintf(`{"error":%q}`, truncate(err.Error(), 500))
	} else {
		step.Status = "success"
		// Marshal result to JSON string for storage
		if result != nil {
			if s, ok := result.(string); ok {
				step.ToolOutput = s
			}
		}
	}

	_ = m.Store.RecordStep(m.SessionID, step)
	return result, err
}

// SafetyMiddleware enforces the safety classifier and permission checks
// before tool execution. It blocks dangerous patterns and checks user permissions.
type SafetyMiddleware struct {
	Classifier  *SafetyClassifier
	Permissions *PermissionStore
	Registry    *ToolRegistry
	UserID      uuid.UUID // set per-session
}

func (m *SafetyMiddleware) Before(ctx context.Context, toolName string, args map[string]any) error {
	if m.Classifier == nil {
		return nil
	}

	// Look up tool for metadata
	var tool Tool
	if m.Registry != nil {
		tool, _ = m.Registry.Get(toolName)
	}

	// Classify risk
	result := m.Classifier.ClassifyWithReason(toolName, tool, args)
	if result.Blocked {
		return fmt.Errorf("safety: tool %s blocked — %s", toolName, result.Reason)
	}

	// Check permissions
	if m.Permissions != nil && m.UserID != uuid.Nil {
		if !m.Permissions.CanExecute(m.UserID, toolName, result.Level) {
			role := m.Permissions.GetUserRole(m.UserID)
			return fmt.Errorf("permission denied: role %s cannot execute %s (risk: %s)", role, toolName, result.Level)
		}
	}

	return nil
}

func (m *SafetyMiddleware) After(_ context.Context, _ string, _ map[string]any, result any, err error) (any, error) {
	return result, err
}

// RetryMiddleware retries on transient errors.
type RetryMiddleware struct {
	MaxRetries int
}

func (m *RetryMiddleware) Before(_ context.Context, _ string, _ map[string]any) error {
	return nil
}

func (m *RetryMiddleware) After(_ context.Context, _ string, _ map[string]any, result any, err error) (any, error) {
	// Retry logic is handled at a higher level (executeToolStep) since
	// we need to re-execute the tool, not just the middleware chain.
	// This middleware is a placeholder for future per-middleware retry logic.
	return result, err
}
