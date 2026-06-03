package agent

import (
	"context"
	"fmt"
)

// CompositeToolExecutor combines Neo4j graph tools with generation pipeline tools
// into a single ToolExecutor interface for the unified agent engine.
type CompositeToolExecutor struct {
	neo4j      *Neo4jToolExecutor
	generation *GenerationToolExecutor
}

// NewCompositeToolExecutor creates a composite executor with both tool sets.
func NewCompositeToolExecutor(neo4j *Neo4jToolExecutor, generation *GenerationToolExecutor) *CompositeToolExecutor {
	return &CompositeToolExecutor{
		neo4j:      neo4j,
		generation: generation,
	}
}

// ListTools returns all tool names from both executors.
func (c *CompositeToolExecutor) ListTools() []string {
	tools := c.neo4j.ListTools()
	if c.generation != nil {
		for _, info := range c.generation.ListToolInfos() {
			tools = append(tools, info.Name)
		}
	}
	return tools
}

// ListToolInfos returns tool descriptions from both executors.
func (c *CompositeToolExecutor) ListToolInfos() []ToolInfo {
	infos := c.neo4j.ListToolInfos()
	if c.generation != nil {
		infos = append(infos, c.generation.ListToolInfos()...)
	}
	return infos
}

// Execute delegates to the appropriate executor based on tool name.
func (c *CompositeToolExecutor) Execute(ctx context.Context, toolName string, argsJSON string) (string, error) {
	if c.generation != nil && c.generation.HasTool(toolName) {
		return c.generation.Execute(ctx, toolName, argsJSON)
	}
	return c.neo4j.Execute(ctx, toolName, argsJSON)
}

// ExecuteTyped delegates to the appropriate executor, surfacing the typed result when
// the underlying executor supports it (the graph executor does; generation tools fall
// back to a nil typed result with the string output). Implements TypedToolExecutor.
func (c *CompositeToolExecutor) ExecuteTyped(ctx context.Context, toolName string, argsJSON string) (any, string, error) {
	if c.generation != nil && c.generation.HasTool(toolName) {
		// Generation tools have no typed-panel consumer; return string only.
		out, err := c.generation.Execute(ctx, toolName, argsJSON)
		return nil, out, err
	}
	return c.neo4j.ExecuteTyped(ctx, toolName, argsJSON)
}

// FilteredToolExecutor wraps a ToolExecutor and restricts available tools to an allow list.
type FilteredToolExecutor struct {
	inner   ToolExecutor
	allowed map[string]bool
}

// NewFilteredToolExecutor creates a filtered executor. If allowedTools contains "*", all tools pass.
func NewFilteredToolExecutor(inner ToolExecutor, allowedTools []string) ToolExecutor {
	if len(allowedTools) == 0 {
		return inner
	}
	for _, t := range allowedTools {
		if t == "*" {
			return inner
		}
	}
	allowed := make(map[string]bool, len(allowedTools))
	for _, t := range allowedTools {
		allowed[t] = true
	}
	return &FilteredToolExecutor{inner: inner, allowed: allowed}
}

// ListTools returns only allowed tool names.
func (f *FilteredToolExecutor) ListTools() []string {
	all := f.inner.ListTools()
	filtered := make([]string, 0, len(all))
	for _, name := range all {
		if f.allowed[name] {
			filtered = append(filtered, name)
		}
	}
	return filtered
}

// ListToolInfos returns only allowed tool infos.
func (f *FilteredToolExecutor) ListToolInfos() []ToolInfo {
	all := f.inner.ListToolInfos()
	filtered := make([]ToolInfo, 0, len(all))
	for _, info := range all {
		if f.allowed[info.Name] {
			filtered = append(filtered, info)
		}
	}
	return filtered
}

// Execute runs the tool only if it's in the allow list.
func (f *FilteredToolExecutor) Execute(ctx context.Context, toolName string, argsJSON string) (string, error) {
	if !f.allowed[toolName] {
		return "", fmt.Errorf("tool %q not allowed in this card deck", toolName)
	}
	return f.inner.Execute(ctx, toolName, argsJSON)
}

// ExecuteTyped enforces the allow list, then forwards to the inner executor's typed
// path when supported, falling back to Execute (nil typed result) otherwise.
// Implements TypedToolExecutor.
func (f *FilteredToolExecutor) ExecuteTyped(ctx context.Context, toolName string, argsJSON string) (any, string, error) {
	if !f.allowed[toolName] {
		return nil, "", fmt.Errorf("tool %q not allowed in this card deck", toolName)
	}
	if typed, ok := f.inner.(TypedToolExecutor); ok {
		return typed.ExecuteTyped(ctx, toolName, argsJSON)
	}
	out, err := f.inner.Execute(ctx, toolName, argsJSON)
	return nil, out, err
}
