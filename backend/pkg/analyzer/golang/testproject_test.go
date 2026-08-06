package golang

import (
	"context"
	"os"
	"testing"
)

// TestAnalyzeTestProject analyzes a realistic multi-package Go project
// and validates that all node/edge types are correctly extracted.
func TestAnalyzeTestProject(t *testing.T) {
	rootDir := "/tmp/test-go-project"
	if _, err := os.Stat(rootDir + "/go.mod"); err != nil {
		t.Skip("test project not found at /tmp/test-go-project")
	}

	analyzer := NewSSAAnalyzer()
	result, err := analyzer.Analyze(context.Background(), rootDir)
	if err != nil {
		t.Fatalf("Analyze failed: %v", err)
	}

	nodeTypes := make(map[string]int)
	for _, node := range result.Nodes {
		nodeTypes[node.Type.String()]++
	}
	edgeTypes := make(map[string]int)
	for _, edge := range result.Edges {
		edgeTypes[edge.Type.String()]++
	}

	t.Logf("=== Test Project Analysis ===")
	t.Logf("Total nodes: %d, Total edges: %d", len(result.Nodes), len(result.Edges))

	t.Log("\nNode types:")
	for k, v := range nodeTypes {
		t.Logf("  %-25s %d", k, v)
	}
	t.Log("\nEdge types:")
	for k, v := range edgeTypes {
		t.Logf("  %-30s %d", k, v)
	}

	// === Validate specific project features ===

	// Packages: models, service, handler, main = 4 project packages
	assertNodeCount(t, nodeTypes, "NODE_TYPE_PACKAGE", 4, ">=")

	// Files: types.go, service.go, handler.go, main.go = 4 files
	assertNodeCount(t, nodeTypes, "NODE_TYPE_FILE", 4, ">=")

	// Structs: User, Project, UserService, Handler = 4
	assertNodeCount(t, nodeTypes, "NODE_TYPE_STRUCT", 4, ">=")

	// Interfaces: Identifiable, Serializable = 2
	assertNodeCount(t, nodeTypes, "NODE_TYPE_INTERFACE", 2, ">=")

	// Fields: User has 5 fields, Project has 3, UserService has 3, Handler has 1 = 12
	assertNodeCount(t, nodeTypes, "NODE_TYPE_FIELD", 10, ">=")

	// Constants: StatusPending, StatusActive, StatusDeleted = 3
	assertNodeCount(t, nodeTypes, "NODE_TYPE_CONSTANT", 3, ">=")

	// Variables: MaxRetries, DefaultTimeout = 2
	assertNodeCount(t, nodeTypes, "NODE_TYPE_VARIABLE", 2, ">=")

	// Named types: Status (type Status int) = 1
	assertNodeCount(t, nodeTypes, "NODE_TYPE_NAMED_TYPE", 1, ">=")

	// Parameters: functions have params
	assertNodeCount(t, nodeTypes, "NODE_TYPE_PARAMETER", 1, ">=")

	// Results: functions have return values
	assertNodeCount(t, nodeTypes, "NODE_TYPE_RESULT", 1, ">=")

	// === Edge types ===

	// IMPORTS: handler→models, handler→service, service→models, main→handler, main→service = 5+
	assertEdgeCount(t, edgeTypes, "EDGE_TYPE_IMPORTS", 5, ">=")

	// IMPLEMENTS: User implements Identifiable + Serializable = 2
	assertEdgeCount(t, edgeTypes, "EDGE_TYPE_IMPLEMENTS", 2, ">=")

	// CALLS: many function calls across packages
	assertEdgeCount(t, edgeTypes, "EDGE_TYPE_CALLS", 5, ">=")

	// CONTAINS: packages contain types/functions/files
	assertEdgeCount(t, edgeTypes, "EDGE_TYPE_CONTAINS", 10, ">=")

	// DEFINES: types define methods
	assertEdgeCount(t, edgeTypes, "EDGE_TYPE_DEFINES", 5, ">=")

	// DECLARES: files declare entities
	assertEdgeCount(t, edgeTypes, "EDGE_TYPE_DECLARES", 5, ">=")

	// LAUNCHES: go s.notifyCreated(u) in CreateUser
	assertEdgeCount(t, edgeTypes, "EDGE_TYPE_LAUNCHES", 1, ">=")

	// DEFERS: defer s.mu.Unlock() in multiple methods
	assertEdgeCount(t, edgeTypes, "EDGE_TYPE_DEFERS", 1, ">=")

	// READS/WRITES: field access
	assertEdgeCount(t, edgeTypes, "EDGE_TYPE_READS", 1, ">=")
	assertEdgeCount(t, edgeTypes, "EDGE_TYPE_WRITES", 1, ">=")

	// ACCEPTS: functions accepting named types (models.User, models.Serializable, etc.)
	assertEdgeCount(t, edgeTypes, "EDGE_TYPE_ACCEPTS", 1, ">=")

	// Verify end_line enrichment
	withEndLine := 0
	for _, n := range result.Nodes {
		if n.Location != nil && n.Location.EndLine > 0 {
			withEndLine++
		}
	}
	t.Logf("\nNodes with end_line: %d / %d", withEndLine, len(result.Nodes))
	if withEndLine == 0 {
		t.Error("No nodes have end_line set")
	}

	// Verify doc comments
	withDoc := 0
	for _, n := range result.Nodes {
		if n.Properties != nil {
			if d, ok := n.Properties["doc"]; ok && d != "" {
				withDoc++
			}
		}
	}
	t.Logf("Nodes with doc: %d / %d", withDoc, len(result.Nodes))
	if withDoc == 0 {
		t.Error("No nodes have doc comments")
	}

	// Print some specific node IDs to verify naming convention
	t.Log("\nSample node IDs:")
	printed := 0
	for _, n := range result.Nodes {
		if printed >= 20 {
			break
		}
		if n.Type.String() != "NODE_TYPE_BASIC_BLOCK" && n.Type.String() != "NODE_TYPE_PARAMETER" && n.Type.String() != "NODE_TYPE_RESULT" {
			t.Logf("  [%s] %s", n.Type.String(), n.Id)
			printed++
		}
	}
}

func assertNodeCount(t *testing.T, types map[string]int, typeName string, expected int, op string) {
	t.Helper()
	actual := types[typeName]
	switch op {
	case ">=":
		if actual < expected {
			t.Errorf("%s: expected >= %d, got %d", typeName, expected, actual)
		}
	case "==":
		if actual != expected {
			t.Errorf("%s: expected %d, got %d", typeName, expected, actual)
		}
	}
}

func assertEdgeCount(t *testing.T, types map[string]int, typeName string, expected int, op string) {
	t.Helper()
	actual := types[typeName]
	switch op {
	case ">=":
		if actual < expected {
			t.Errorf("%s: expected >= %d, got %d", typeName, expected, actual)
		}
	}
}
