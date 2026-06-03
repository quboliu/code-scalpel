package agent

import (
	"context"
	"encoding/json"
	"fmt"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// FileContentProvider abstracts file content retrieval so the executor
// does not depend on the full files API package.
type FileContentProvider interface {
	GetContentByProjectID(ctx context.Context, projectID, filePath string) (string, error)
}

// Neo4jToolExecutor implements ToolExecutor by delegating to a ToolRegistry.
// This is the backward-compatible adapter: the external interface (ListTools,
// ListToolInfos, Execute) remains unchanged, but internally all tools are
// now registered via the Tool interface rather than a switch statement.
type Neo4jToolExecutor struct {
	registry     *ToolRegistry
	client       *neo4jclient.Client
	fileProvider FileContentProvider
}

// NewNeo4jToolExecutor creates a tool executor backed by the Neo4j client.
// It builds a ToolRegistry and registers all graph tools.
// fileProvider is optional — pass nil if source code retrieval is not needed.
func NewNeo4jToolExecutor(client *neo4jclient.Client, fileProvider FileContentProvider) *Neo4jToolExecutor {
	registry := NewToolRegistry()
	// Import and register tools via the tools sub-package.
	// This is done lazily at the call site (router.go) to avoid import cycles.
	// The executor stores the registry for later tool dispatch.
	return &Neo4jToolExecutor{
		registry:     registry,
		client:       client,
		fileProvider: fileProvider,
	}
}

// Registry returns the underlying ToolRegistry.
// Callers can use this to register additional tools or convert to ToolDefinitions.
func (e *Neo4jToolExecutor) Registry() *ToolRegistry {
	return e.registry
}

// SetRegistry replaces the internal registry. Used during initialization
// when tools are registered externally (e.g., by the tools sub-package).
func (e *Neo4jToolExecutor) SetRegistry(r *ToolRegistry) {
	e.registry = r
}

// ListTools returns all available tool names.
func (e *Neo4jToolExecutor) ListTools() []string {
	return e.registry.Names()
}

// ListToolInfos returns detailed descriptions of all available tools.
func (e *Neo4jToolExecutor) ListToolInfos() []ToolInfo {
	return e.registry.ToToolInfos()
}

// Execute runs a tool by name with JSON args and returns JSON output.
func (e *Neo4jToolExecutor) Execute(ctx context.Context, toolName string, argsJSON string) (string, error) {
	_, out, err := e.ExecuteTyped(ctx, toolName, argsJSON)
	return out, err
}

// ExecuteTyped runs a tool and returns both its concrete typed result (the tool's
// native return value, e.g. []neo4jclient.EntitySummary) and the JSON-encoded string
// form. The string is identical to what Execute returns. Implements TypedToolExecutor.
func (e *Neo4jToolExecutor) ExecuteTyped(ctx context.Context, toolName string, argsJSON string) (any, string, error) {
	tool, ok := e.registry.Get(toolName)
	if !ok {
		return nil, "", fmt.Errorf("unknown tool: %s", toolName)
	}

	var args map[string]any
	if err := json.Unmarshal([]byte(argsJSON), &args); err != nil {
		return nil, "", fmt.Errorf("parse tool args: %w", err)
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
