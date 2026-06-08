package agent

import (
	"context"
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
