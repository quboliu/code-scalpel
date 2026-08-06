// Package agent implements the ReAct-based autonomous analysis engine.
package agent

import "context"

// Tool is the interface that all analysis tools must implement.
// Each tool is self-describing and self-contained: it carries its own
// metadata (name, description, parameters, capabilities) and execution logic.
//
// This design is inspired by Claude Code's Tool interface, where every tool
// registers independently and the agent loop dispatches by name without
// knowledge of specific tool implementations.
type Tool interface {
	// --- Metadata ---

	// Name returns the unique identifier for this tool.
	Name() string

	// Description returns a human/LLM-readable description of what the tool does.
	Description() string

	// Parameters returns the parameter definitions for this tool.
	Parameters() []ToolParam

	// --- Capability declarations ---

	// IsReadOnly returns true if this tool has no side effects.
	IsReadOnly() bool

	// IsConcurrencySafe returns true if this tool can be executed
	// concurrently with other tools without conflicts.
	IsConcurrencySafe() bool

	// Category returns the tool's category for grouping and filtering.
	Category() ToolCategory

	// --- Execution ---

	// Validate checks args before execution and returns an error if invalid.
	Validate(args map[string]any) error

	// Execute runs the tool with the given arguments and returns the result.
	Execute(ctx context.Context, args map[string]any) (any, error)
}

// ContextArgApplier is an optional capability for tools whose effective
// arguments depend on trusted per-run context. The built-in dispatcher and
// registry executor call it before Validate, so context-forced args cannot be
// rejected based on stale LLM-supplied values.
type ContextArgApplier interface {
	ApplyContextArgs(ctx context.Context, args map[string]any)
}

// LLMAwareTool is an optional interface for tools that need LLM assets.
// Tools implementing this interface receive a provider from the Per-Tool
// LLM routing system before each execution via dispatchTool.
//
// The provider parameter is agent.CompletionProvider. Tools that need
// generation.CompletionProvider should use the ProviderUnwrapper interface
// to access the underlying provider.
type LLMAwareTool interface {
	Tool
	// SetLLMProvider injects the routed LLM provider for the next execution.
	SetLLMProvider(provider CompletionProvider, model string)
}

// ProviderUnwrapper is an optional interface for adapter providers that wrap
// another provider from a different package (e.g., generation.CompletionProvider).
// This allows tools to access the underlying provider for direct use.
type ProviderUnwrapper interface {
	// Unwrap returns the underlying provider instance.
	Unwrap() any
}

// ToolParam describes a single parameter of a tool.
type ToolParam struct {
	Name        string   `json:"name"`
	Type        string   `json:"type"` // "string", "integer", "array", "boolean"
	Required    bool     `json:"required"`
	Description string   `json:"description"`
	Enum        []string `json:"enum,omitempty"`
}

// ToolCategory classifies tools for grouping and UI display.
type ToolCategory string

const (
	ToolCategoryGraph      ToolCategory = "graph"      // Knowledge graph queries
	ToolCategoryFile       ToolCategory = "file"       // File operations
	ToolCategoryMeta       ToolCategory = "meta"       // Meta tools (search_tools, etc.)
	ToolCategoryGeneration ToolCategory = "generation" // Generation pipeline tools
	ToolCategoryPlatform   ToolCategory = "platform"   // Platform-level tools (Cody)
)

// ToolToInfo converts a Tool to the legacy ToolInfo format for backward compatibility.
func ToolToInfo(t Tool) ToolInfo {
	params := t.Parameters()
	args := make([]ToolArgInfo, len(params))
	for i, p := range params {
		args[i] = ToolArgInfo{
			Name:        p.Name,
			Type:        p.Type,
			Required:    p.Required,
			Description: p.Description,
		}
	}
	return ToolInfo{
		Name:        t.Name(),
		Description: t.Description(),
		Args:        args,
	}
}

// ToolToDefinition converts a Tool to a ToolDefinition for LLM tool_use API.
func ToolToDefinition(t Tool) ToolDefinition {
	params := t.Parameters()
	properties := make(map[string]any, len(params))
	var required []string

	for _, p := range params {
		prop := map[string]any{
			"type":        p.Type,
			"description": p.Description,
		}
		if len(p.Enum) > 0 {
			prop["enum"] = p.Enum
		}
		properties[p.Name] = prop
		if p.Required {
			required = append(required, p.Name)
		}
	}

	schema := map[string]any{
		"type":       "object",
		"properties": properties,
	}
	if len(required) > 0 {
		schema["required"] = required
	}

	return ToolDefinition{
		Name:        t.Name(),
		Description: t.Description(),
		InputSchema: schema,
	}
}

// ToolMeta is a detailed tool descriptor for frontend display.
type ToolMeta struct {
	Name              string       `json:"name"`
	Description       string       `json:"description"`
	Category          ToolCategory `json:"category"`
	Parameters        []ToolParam  `json:"parameters"`
	IsReadOnly        bool         `json:"is_read_only"`
	IsConcurrencySafe bool         `json:"is_concurrency_safe"`
}

// ToolToMeta converts a Tool to ToolMeta for detailed frontend display.
func ToolToMeta(t Tool) ToolMeta {
	return ToolMeta{
		Name:              t.Name(),
		Description:       t.Description(),
		Category:          t.Category(),
		Parameters:        t.Parameters(),
		IsReadOnly:        t.IsReadOnly(),
		IsConcurrencySafe: t.IsConcurrencySafe(),
	}
}

// DeferrableTool is an optional interface for tools that support deferred loading.
// Deferred tools are excluded from the initial prompt and discovered via ToolSearch.
type DeferrableTool interface {
	Tool
	// ShouldDefer returns true if this tool should be loaded on-demand via ToolSearch.
	ShouldDefer() bool
	// SearchHint returns a short keyword phrase for ToolSearch matching.
	SearchHint() string
}

// ToolWithResultLimit is an optional interface for tools that declare a custom
// result size limit. Returning 0 uses the system default.
type ToolWithResultLimit interface {
	Tool
	MaxResultSizeChars() int
}

// ToolDefinition is the JSON Schema format for LLM tool_use API.
type ToolDefinition struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"input_schema"`
}
