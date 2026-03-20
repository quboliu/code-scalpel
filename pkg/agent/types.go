// Package agent implements the ReAct-based autonomous analysis engine.
// It orchestrates LLM planning and MCP tool execution to perform
// multi-step code analysis tasks.
package agent

import (
	"context"
	"time"

	"github.com/google/uuid"
)

// CompletionProvider abstracts LLM completion so the agent is not
// bound to a single provider.
type CompletionProvider interface {
	Name() string
	Available() bool
	Complete(ctx context.Context, req CompletionRequest) (*CompletionResult, error)
}

// CompletionRequest is a simplified LLM request for agent reasoning.
type CompletionRequest struct {
	Model        string
	SystemPrompt string
	UserPrompt   string
}

// CompletionResult is a simplified LLM response.
type CompletionResult struct {
	Provider     string
	Model        string
	Content      string
	FinishReason string
}

// ToolExecutor abstracts the execution of analysis tools against the
// knowledge graph.  The real implementation delegates to neo4jclient.Client.
type ToolExecutor interface {
	// ListTools returns the names of all available tools.
	ListTools() []string
	// Execute runs a named tool with JSON-encoded arguments and returns
	// a JSON-encoded result.
	Execute(ctx context.Context, toolName string, argsJSON string) (string, error)
}

// AnalyzeRequest is the input for a strategy-based analysis.
type AnalyzeRequest struct {
	ProjectID uuid.UUID         `json:"project_id"`
	Strategy  string            `json:"strategy"`
	Options   map[string]string `json:"options,omitempty"`
}

// AskRequest is the input for a free-form question.
type AskRequest struct {
	ProjectID uuid.UUID         `json:"project_id"`
	Query     string            `json:"query"`
	Options   map[string]string `json:"options,omitempty"`
}

// SessionResult is returned when querying a session.
type SessionResult struct {
	ID          uuid.UUID  `json:"id"`
	ProjectID   uuid.UUID  `json:"project_id"`
	TaskType    string     `json:"task_type"`
	Strategy    string     `json:"strategy,omitempty"`
	Status      string     `json:"status"`
	StepCount   int        `json:"step_count"`
	Result      string     `json:"result,omitempty"`
	ErrorMsg    string     `json:"error_message,omitempty"`
	CreatedAt   time.Time  `json:"created_at"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
}

// StepResult is a single step in an agent session.
type StepResult struct {
	StepNumber int    `json:"step_number"`
	StepType   string `json:"step_type"`
	ToolName   string `json:"tool_name,omitempty"`
	ToolInput  string `json:"tool_input,omitempty"`
	ToolOutput string `json:"tool_output,omitempty"`
	Reasoning  string `json:"reasoning,omitempty"`
	DurationMs int    `json:"duration_ms"`
	Status     string `json:"status"`
}

// plannedAction is what the LLM planner decides as the next step.
type plannedAction struct {
	Done      bool   `json:"done"`
	ToolName  string `json:"tool_name,omitempty"`
	ToolArgs  string `json:"tool_args,omitempty"`
	Reasoning string `json:"reasoning"`
}
