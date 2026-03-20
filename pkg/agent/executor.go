package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// Neo4jToolExecutor implements ToolExecutor by delegating to neo4jclient.Client.
type Neo4jToolExecutor struct {
	client *neo4jclient.Client
}

// NewNeo4jToolExecutor creates a tool executor backed by the Neo4j client.
func NewNeo4jToolExecutor(client *neo4jclient.Client) *Neo4jToolExecutor {
	return &Neo4jToolExecutor{client: client}
}

// ListTools returns all available tool names.
func (e *Neo4jToolExecutor) ListTools() []string {
	return []string{
		"list_packages",
		"list_package_contents",
		"get_entity_detail",
		"get_file_declarations",
		"get_transitive_deps",
		"detect_circular_deps",
		"get_callers",
		"get_callees",
		"get_call_path",
		"get_call_hotspots",
		"analyze_impact",
		"get_implementations",
		"get_interfaces_of",
		"get_field_access",
		"detect_write_conflicts",
		"get_complexity_report",
		"detect_dead_code",
		"get_coupling_report",
		"get_goroutine_launches",
	}
}

// Execute runs a tool by name with JSON args and returns JSON output.
func (e *Neo4jToolExecutor) Execute(ctx context.Context, toolName string, argsJSON string) (string, error) {
	var args map[string]any
	if err := json.Unmarshal([]byte(argsJSON), &args); err != nil {
		return "", fmt.Errorf("parse tool args: %w", err)
	}

	getString := func(key string) string {
		v, _ := args[key].(string)
		return v
	}
	getInt := func(key string, def int) int {
		switch v := args[key].(type) {
		case float64:
			return int(v)
		case int:
			return v
		default:
			return def
		}
	}
	getStringSlice := func(key string) []string {
		raw, ok := args[key].([]any)
		if !ok {
			return nil
		}
		out := make([]string, 0, len(raw))
		for _, v := range raw {
			if s, ok := v.(string); ok {
				out = append(out, s)
			}
		}
		return out
	}

	projectID := getString("project_id")

	var result any
	var err error

	switch strings.ToLower(toolName) {
	case "list_packages":
		result, err = e.client.ListPackages(ctx, projectID, getString("filter"))
	case "list_package_contents":
		result, err = e.client.ListPackageContents(ctx, projectID, getString("package"), getString("kind"))
	case "get_entity_detail":
		result, err = e.client.GetEntityDetail(ctx, projectID, getString("entity_id"))
	case "get_file_declarations":
		result, err = e.client.GetFileDeclarations(ctx, projectID, getString("file"))
	case "get_transitive_deps":
		result, err = e.client.GetTransitiveDeps(ctx, projectID, getString("package"), getInt("max_depth", 5))
	case "detect_circular_deps":
		result, err = e.client.DetectCircularDeps(ctx, projectID)
	case "get_callers":
		result, err = e.client.GetCallers(ctx, projectID, getString("function_id"), getInt("max_depth", 3))
	case "get_callees":
		result, err = e.client.GetCallees(ctx, projectID, getString("function_id"), getInt("max_depth", 3))
	case "get_call_path":
		result, err = e.client.GetCallPath(ctx, projectID, getString("from_id"), getString("to_id"), getInt("max_depth", 10))
	case "get_call_hotspots":
		result, err = e.client.GetCallHotspots(ctx, projectID, getInt("limit", 20))
	case "analyze_impact":
		result, err = e.client.AnalyzeImpact(ctx, projectID, getString("entity_id"), getInt("max_depth", 3))
	case "get_implementations":
		result, err = e.client.GetImplementations(ctx, projectID, getString("interface_id"))
	case "get_interfaces_of":
		result, err = e.client.GetInterfacesOf(ctx, projectID, getString("type_id"))
	case "get_field_access":
		result, err = e.client.GetFieldAccess(ctx, projectID, getString("field_id"))
	case "detect_write_conflicts":
		result, err = e.client.DetectWriteConflicts(ctx, projectID)
	case "get_complexity_report":
		result, err = e.client.GetComplexityReport(ctx, projectID, getInt("min_complexity", 5), getInt("limit", 50))
	case "detect_dead_code":
		result, err = e.client.DetectDeadCode(ctx, projectID, getStringSlice("exclude_patterns"))
	case "get_coupling_report":
		result, err = e.client.GetCouplingReport(ctx, projectID)
	case "get_goroutine_launches":
		result, err = e.client.GetGoroutineLaunches(ctx, projectID)
	default:
		return "", fmt.Errorf("unknown tool: %s", toolName)
	}

	if err != nil {
		return "", err
	}

	out, err := json.Marshal(result)
	if err != nil {
		return "", fmt.Errorf("marshal tool result: %w", err)
	}
	return string(out), nil
}
