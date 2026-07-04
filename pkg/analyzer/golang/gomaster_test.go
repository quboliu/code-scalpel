package golang

import (
	"context"
	"fmt"
	"os"
	"testing"
)

// TestAnalyzeGin analyzes the gin-gonic/gin framework source code
// (a real-world, multi-file, multi-interface Go project) to verify
// the analyzer handles production codebases correctly.
func TestAnalyzeGin(t *testing.T) {
	rootDir := "/tmp/gin-test/gin-1.10.0"
	if _, err := os.Stat(rootDir + "/go.mod"); err != nil {
		t.Skipf("Gin source not available at %s; set up a local gin checkout before running this optional production-code analyzer test", rootDir)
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

	t.Logf("=== Gin Framework Analysis ===")
	t.Logf("Total nodes: %d", len(result.Nodes))
	t.Logf("Total edges: %d", len(result.Edges))

	t.Log("\nNode types:")
	for k, v := range nodeTypes {
		t.Logf("  %-25s %d", k, v)
	}
	t.Log("\nEdge types:")
	for k, v := range edgeTypes {
		t.Logf("  %-30s %d", k, v)
	}

	// Gin should have plenty of each
	if len(result.Nodes) < 500 {
		t.Errorf("Expected >500 nodes for gin, got %d", len(result.Nodes))
	}

	mustHaveNodes := []string{
		"NODE_TYPE_PACKAGE", "NODE_TYPE_FILE", "NODE_TYPE_STRUCT",
		"NODE_TYPE_INTERFACE", "NODE_TYPE_FUNCTION", "NODE_TYPE_METHOD",
		"NODE_TYPE_FIELD", "NODE_TYPE_CONSTANT",
	}
	for _, nt := range mustHaveNodes {
		if nodeTypes[nt] == 0 {
			t.Errorf("Missing node type: %s", nt)
		}
	}

	mustHaveEdges := []string{
		"EDGE_TYPE_CONTAINS", "EDGE_TYPE_DEFINES", "EDGE_TYPE_CALLS",
		"EDGE_TYPE_IMPORTS", "EDGE_TYPE_IMPLEMENTS", "EDGE_TYPE_DECLARES",
	}
	for _, et := range mustHaveEdges {
		if edgeTypes[et] == 0 {
			t.Errorf("Missing edge type: %s", et)
		}
	}

	// Summary
	t.Log("\n=== Summary ===")
	t.Logf("Packages: %d, Files: %d", nodeTypes["NODE_TYPE_PACKAGE"], nodeTypes["NODE_TYPE_FILE"])
	t.Logf("Structs: %d, Interfaces: %d", nodeTypes["NODE_TYPE_STRUCT"], nodeTypes["NODE_TYPE_INTERFACE"])
	t.Logf("Functions: %d, Methods: %d", nodeTypes["NODE_TYPE_FUNCTION"], nodeTypes["NODE_TYPE_METHOD"])
	t.Logf("IMPORTS: %d, IMPLEMENTS: %d, CALLS: %d", edgeTypes["EDGE_TYPE_IMPORTS"], edgeTypes["EDGE_TYPE_IMPLEMENTS"], edgeTypes["EDGE_TYPE_CALLS"])
	t.Logf("LAUNCHES: %d, DEFERS: %d", edgeTypes["EDGE_TYPE_LAUNCHES"], edgeTypes["EDGE_TYPE_DEFERS"])
	t.Logf("READS: %d, WRITES: %d", edgeTypes["EDGE_TYPE_READS"], edgeTypes["EDGE_TYPE_WRITES"])

	if result.Metrics != nil {
		fmt.Printf("\nMetrics: nodes=%d edges=%d\n",
			result.Metrics.TotalNodes, result.Metrics.TotalEdges)
	}
}
