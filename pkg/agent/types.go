// Package agent implements the ReAct-based autonomous analysis engine.
// It orchestrates LLM planning and MCP tool execution to perform
// multi-step code analysis tasks.
package agent

import (
	"context"
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

// ToolInfo describes a tool available to the agent, including its parameters
// and usage example. This allows the LLM planner to make informed tool selections.
type ToolInfo struct {
	Name        string        `json:"name"`
	Description string        `json:"description"`
	Args        []ToolArgInfo `json:"args"`
	Example     string        `json:"example,omitempty"`
}

// ToolArgInfo describes a single parameter of a tool.
type ToolArgInfo struct {
	Name        string `json:"name"`
	Type        string `json:"type"` // "string", "int", "[]string"
	Required    bool   `json:"required"`
	Description string `json:"description"`
}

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
	Provider         string
	Model            string
	Content          string
	FinishReason     string
	PromptTokens     int // input token count from LLM usage
	CompletionTokens int // output token count from LLM usage
	TotalTokens      int // total token count from LLM usage
}

// ToolExecutor abstracts the execution of analysis tools against the
// knowledge graph.  The real implementation delegates to neo4jclient.Client.
type ToolExecutor interface {
	// ListTools returns the names of all available tools.
	ListTools() []string
	// ListToolInfos returns detailed descriptions of all available tools.
	ListToolInfos() []ToolInfo
	// Execute runs a named tool with JSON-encoded arguments and returns
	// a JSON-encoded result.
	Execute(ctx context.Context, toolName string, argsJSON string) (string, error)
}

// TypedToolExecutor is an optional capability on a ToolExecutor: ExecuteTyped runs
// a tool and returns both the concrete typed result (the tool's native return value,
// e.g. []neo4jclient.EntitySummary) and its JSON-encoded string form. In-process
// consumers (the QA side-panel builder) type-switch on the typed result instead of
// re-parsing the string; the string is identical to what Execute returns, so the
// wire contract and every existing string consumer are unaffected.
//
// Executors that do not implement this interface are still fully usable via Execute;
// callers must feature-detect with a type assertion and fall back to Execute.
type TypedToolExecutor interface {
	ToolExecutor
	ExecuteTyped(ctx context.Context, toolName string, argsJSON string) (result any, output string, err error)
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
	ID             uuid.UUID  `json:"id"`
	ProjectID      *uuid.UUID `json:"project_id"`
	TaskType       string     `json:"task_type"`
	Strategy       string     `json:"strategy,omitempty"`
	Status         string     `json:"status"`
	StepCount      int        `json:"step_count"`
	Result         string     `json:"result,omitempty"`
	ErrorMsg       string     `json:"error_message,omitempty"`
	SkillID        *uuid.UUID `json:"skill_id,omitempty"`
	SkillSlug      string     `json:"skill_slug,omitempty"`
	ArtifactID     *uuid.UUID `json:"artifact_id,omitempty"`
	OutputFormat   string     `json:"output_format,omitempty"`
	OutputLanguage string     `json:"output_language,omitempty"`
	// Aggregated metrics
	TotalDurationMs       int `json:"total_duration_ms"`
	TotalToolCalls        int `json:"total_tool_calls"`
	TotalToolErrors       int `json:"total_tool_errors"`
	TotalPromptTokens     int `json:"total_prompt_tokens"`
	TotalCompletionTokens int `json:"total_completion_tokens"`

	// Session relay
	ParentSessionID *uuid.UUID `json:"parent_session_id,omitempty"`
	RelayChainID    *uuid.UUID `json:"relay_chain_id,omitempty"`
	RelaySequence   int        `json:"relay_sequence,omitempty"`

	CreatedAt   time.Time  `json:"created_at"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
}

// StepResult is a single step in an agent session.
type StepResult struct {
	StepNumber       int    `json:"step_number"`
	StepType         string `json:"step_type"`
	ToolName         string `json:"tool_name,omitempty"`
	ToolInput        string `json:"tool_input,omitempty"`
	ToolOutput       string `json:"tool_output,omitempty"`
	Reasoning        string `json:"reasoning,omitempty"`
	DurationMs       int    `json:"duration_ms"`
	PromptTokens     int    `json:"prompt_tokens"`
	CompletionTokens int    `json:"completion_tokens"`
	Status           string `json:"status"`
}

// ChatCompletionProvider extends CompletionProvider with multi-turn
// conversation support and native tool_use capabilities.
//
// When SupportsToolUse() returns true, the agent loop uses the LLM's
// native tool calling (Claude tool_use, OpenAI function calling) instead
// of the custom Planner. This eliminates the extra LLM call per step
// and leverages the provider's trained tool selection.
type ChatCompletionProvider interface {
	CompletionProvider // Backward compatible

	// ChatComplete sends a multi-turn conversation request with optional tool definitions.
	ChatComplete(ctx context.Context, req ChatCompletionRequest) (*ChatCompletionResult, error)

	// SupportsToolUse returns true if this provider supports native tool_use.
	// When true, the agent loop uses native tool_use mode.
	// When false, it falls back to the Planner-based ReAct loop.
	SupportsToolUse() bool
}

// SystemPromptBlock is a segment of the system prompt with optional cache control.
// Providers that support prompt caching (e.g. Claude) use CacheControl to mark
// cacheable segments. Providers without caching ignore it.
type SystemPromptBlock struct {
	Text         string `json:"text"`
	CacheControl string `json:"cache_control,omitempty"` // "ephemeral" = cacheable
}

// ChatCompletionRequest is a multi-turn conversation request.
type ChatCompletionRequest struct {
	Model        string
	SystemPrompt string // simple string prompt (backward compatible)
	// SystemPromptBlocks replaces SystemPrompt when set.
	// Supports segment-level cache control.
	SystemPromptBlocks []SystemPromptBlock
	Messages           []Message
	Tools              []ToolDefinition // LLM tool_use definitions
	MaxTokens          int
	Temperature        float64
	Thinking           *ThinkingConfig // extended thinking configuration
}

// ChatCompletionResult is the response from a ChatComplete call.
type ChatCompletionResult struct {
	Provider         string
	Model            string
	Content          []ContentBlock // May contain text + tool_use blocks
	StopReason       StopReason
	PromptTokens     int
	CompletionTokens int
}

// plannedAction is what the LLM planner decides as the next step.
// The planner can choose one of four actions:
//   - Done=true: stop and synthesize
//   - Think non-empty: record a thinking step without calling any tool
//   - Parallel non-empty: execute multiple independent tools in parallel
//   - ToolName non-empty: execute a single tool
type plannedAction struct {
	Done      bool            `json:"done"`
	Think     string          `json:"think,omitempty"`
	Parallel  []toolCall      `json:"parallel,omitempty"`
	ToolName  string          `json:"tool_name,omitempty"`
	ToolArgs  json.RawMessage `json:"tool_args,omitempty"`
	Reasoning string          `json:"reasoning"`
}

// toolCall represents a single tool invocation within a parallel batch.
type toolCall struct {
	ToolName string          `json:"tool_name"`
	ToolArgs json.RawMessage `json:"tool_args"`
}
