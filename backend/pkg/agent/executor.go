package agent

import (
	"context"
	"encoding/json"
	"fmt"
)

// RegistryToolExecutor implements ToolExecutor by delegating to a ToolRegistry.
type RegistryToolExecutor struct {
	registry *ToolRegistry
}

// NewRegistryToolExecutor creates a tool executor backed by a registry.
func NewRegistryToolExecutor(registry *ToolRegistry) *RegistryToolExecutor {
	if registry == nil {
		registry = NewToolRegistry()
	}
	return &RegistryToolExecutor{registry: registry}
}

// Registry returns the underlying ToolRegistry.
// Callers can use this to register additional tools or convert to ToolDefinitions.
func (e *RegistryToolExecutor) Registry() *ToolRegistry {
	return e.registry
}

// ListTools returns all available tool names.
func (e *RegistryToolExecutor) ListTools() []string {
	return e.registry.Names()
}

// ListToolInfos returns detailed descriptions of all available tools.
func (e *RegistryToolExecutor) ListToolInfos() []ToolInfo {
	return e.registry.ToToolInfos()
}

// Execute runs a tool by name with JSON args and returns JSON output.
func (e *RegistryToolExecutor) Execute(ctx context.Context, toolName string, argsJSON string) (string, error) {
	_, out, err := e.ExecuteTyped(ctx, toolName, argsJSON)
	return out, err
}

// ExecuteTyped runs a tool and returns both its concrete typed result and the
// JSON-encoded string form. The string is identical to what Execute returns.
// Implements TypedToolExecutor.
func (e *RegistryToolExecutor) ExecuteTyped(ctx context.Context, toolName string, argsJSON string) (any, string, error) {
	tool, ok := e.registry.Get(toolName)
	if !ok {
		return nil, "", fmt.Errorf("unknown tool: %s", toolName)
	}

	var args map[string]any
	if err := json.Unmarshal([]byte(argsJSON), &args); err != nil {
		return nil, "", fmt.Errorf("parse tool args: %w", err)
	}

	if applier, ok := tool.(ContextArgApplier); ok {
		applier.ApplyContextArgs(ctx, args)
	}

	if err := tool.Validate(args); err != nil {
		return nil, "", fmt.Errorf("validate args for %s: %w", toolName, err)
	}

	result, err := tool.Execute(ctx, args)
	if err != nil {
		return nil, "", err
	}

	out, err := json.Marshal(result)
	if err != nil {
		return nil, "", fmt.Errorf("marshal tool result: %w", err)
	}
	return result, string(out), nil
}
