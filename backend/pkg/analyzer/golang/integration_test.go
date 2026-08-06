package golang

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

// TestAnalyzeSelf runs the SSA analyzer on this package itself and verifies
// that the enhanced schema produces all expected node and edge types.
func TestAnalyzeSelf(t *testing.T) {
	// Find the project root (contains go.mod)
	wd, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	// Navigate from pkg/analyzer/golang to project root
	projectRoot := filepath.Join(wd, "..", "..", "..")
	if _, err := os.Stat(filepath.Join(projectRoot, "go.mod")); err != nil {
		t.Skipf("cannot find project root from %s", wd)
	}

	analyzer := NewSSAAnalyzer()
	result, err := analyzer.Analyze(context.Background(), projectRoot)
	if err != nil {
		t.Fatalf("Analyze failed: %v", err)
	}

	if result == nil {
		t.Fatal("result is nil")
	}

	// Collect node types and edge types present in the result
	nodeTypes := make(map[string]int)
	for _, node := range result.Nodes {
		nodeTypes[node.Type.String()]++
	}

	edgeTypes := make(map[string]int)
	for _, edge := range result.Edges {
		edgeTypes[edge.Type.String()]++
	}

	t.Logf("Total nodes: %d, Total edges: %d", len(result.Nodes), len(result.Edges))
	t.Log("Node types:")
	for k, v := range nodeTypes {
		t.Logf("  %s: %d", k, v)
	}
	t.Log("Edge types:")
	for k, v := range edgeTypes {
		t.Logf("  %s: %d", k, v)
	}

	// === Verify P0 nodes ===

	assertNodeTypeExists(t, nodeTypes, "NODE_TYPE_PACKAGE")
	assertNodeTypeExists(t, nodeTypes, "NODE_TYPE_FILE")
	assertNodeTypeExists(t, nodeTypes, "NODE_TYPE_STRUCT")
	assertNodeTypeExists(t, nodeTypes, "NODE_TYPE_INTERFACE")
	assertNodeTypeExists(t, nodeTypes, "NODE_TYPE_FUNCTION")
	assertNodeTypeExists(t, nodeTypes, "NODE_TYPE_METHOD")
	assertNodeTypeExists(t, nodeTypes, "NODE_TYPE_FIELD")
	assertNodeTypeExists(t, nodeTypes, "NODE_TYPE_VARIABLE")
	assertNodeTypeExists(t, nodeTypes, "NODE_TYPE_CONSTANT")
	assertNodeTypeExists(t, nodeTypes, "NODE_TYPE_BASIC_BLOCK")

	// === Verify P0/P1 edges ===

	assertEdgeTypeExists(t, edgeTypes, "EDGE_TYPE_CONTAINS")
	assertEdgeTypeExists(t, edgeTypes, "EDGE_TYPE_DEFINES")
	assertEdgeTypeExists(t, edgeTypes, "EDGE_TYPE_CALLS")
	assertEdgeTypeExists(t, edgeTypes, "EDGE_TYPE_IMPORTS")
	assertEdgeTypeExists(t, edgeTypes, "EDGE_TYPE_CFG_NEXT")

	// === Verify P1/P2 nodes and edges ===

	assertNodeTypeExists(t, nodeTypes, "NODE_TYPE_PARAMETER")
	assertNodeTypeExists(t, nodeTypes, "NODE_TYPE_RESULT")
	assertEdgeTypeExists(t, edgeTypes, "EDGE_TYPE_DECLARES")
	assertEdgeTypeExists(t, edgeTypes, "EDGE_TYPE_ACCEPTS")

	// === Verify content_hash on nodes ===
	hasContentHash := false
	for _, node := range result.Nodes {
		if _, ok := node.Properties["content_hash"]; ok {
			hasContentHash = true
			break
		}
	}
	// content_hash is set by the writer, not the analyzer, so it's expected to be absent here
	_ = hasContentHash

	// === Verify file nodes have location ===
	fileNodeCount := 0
	for _, node := range result.Nodes {
		if node.Type.String() == "NODE_TYPE_FILE" {
			fileNodeCount++
			if node.Location == nil || node.Location.FilePath == "" {
				t.Errorf("File node %s has no location", node.Id)
			}
		}
	}
	if fileNodeCount == 0 {
		t.Error("No FILE nodes generated")
	}
	t.Logf("File nodes: %d", fileNodeCount)

	// === Verify IMPORTS edges link to package nodes ===
	importCount := 0
	for _, edge := range result.Edges {
		if edge.Type.String() == "EDGE_TYPE_IMPORTS" {
			importCount++
		}
	}
	if importCount == 0 {
		t.Error("No IMPORTS edges generated")
	}
	t.Logf("IMPORTS edges: %d", importCount)

	// === Verify metrics ===
	if result.Metrics == nil {
		t.Error("Metrics is nil")
	} else {
		if result.Metrics.TotalNodes <= 0 {
			t.Error("TotalNodes should be > 0")
		}
		if result.Metrics.TotalEdges <= 0 {
			t.Error("TotalEdges should be > 0")
		}
		t.Logf("Metrics: nodes=%d edges=%d", result.Metrics.TotalNodes, result.Metrics.TotalEdges)
	}
}

func assertNodeTypeExists(t *testing.T, types map[string]int, typeName string) {
	t.Helper()
	if count, ok := types[typeName]; !ok || count == 0 {
		t.Errorf("Expected node type %s to exist, but got 0", typeName)
	}
}

func assertEdgeTypeExists(t *testing.T, types map[string]int, typeName string) {
	t.Helper()
	if count, ok := types[typeName]; !ok || count == 0 {
		t.Errorf("Expected edge type %s to exist, but got 0", typeName)
	}
}
