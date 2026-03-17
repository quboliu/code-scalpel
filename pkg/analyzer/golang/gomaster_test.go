package golang

import (
	"context"
	"fmt"
	"os"
	"testing"
)

// TestAnalyzeGoMaster analyzes the Go standard library source tree
// extracted from example/go-master.zip to verify the analyzer handles
// large real-world codebases and the special GOROOT layout.
func TestAnalyzeGoMaster(t *testing.T) {
	rootDir := "/tmp/go-master-test/go-master"
	if _, err := os.Stat(rootDir); err != nil {
		t.Skipf("Go master source not extracted at %s — run: unzip example/go-master.zip -d /tmp/go-master-test/", rootDir)
	}

	analyzer := NewSSAAnalyzer()
	result, err := analyzer.Analyze(context.Background(), rootDir)
	if err != nil {
		t.Fatalf("Analyze failed: %v", err)
	}

	// Collect stats
	nodeTypes := make(map[string]int)
	for _, node := range result.Nodes {
		nodeTypes[node.Type.String()]++
	}
	edgeTypes := make(map[string]int)
	for _, edge := range result.Edges {
		edgeTypes[edge.Type.String()]++
	}

	t.Logf("=== Go Standard Library Analysis Results ===")
	t.Logf("Total nodes: %d", len(result.Nodes))
	t.Logf("Total edges: %d", len(result.Edges))
	t.Log("")
	t.Log("Node types:")
	for k, v := range nodeTypes {
		t.Logf("  %-25s %d", k, v)
	}
	t.Log("")
	t.Log("Edge types:")
	for k, v := range edgeTypes {
		t.Logf("  %-30s %d", k, v)
	}

	// Basic assertions
	if len(result.Nodes) < 1000 {
		t.Errorf("Expected >1000 nodes for Go stdlib, got %d", len(result.Nodes))
	}
	if len(result.Edges) < 1000 {
		t.Errorf("Expected >1000 edges for Go stdlib, got %d", len(result.Edges))
	}

	// Verify key node types exist
	mustHaveNodes := []string{
		"NODE_TYPE_PACKAGE", "NODE_TYPE_FILE", "NODE_TYPE_STRUCT",
		"NODE_TYPE_INTERFACE", "NODE_TYPE_FUNCTION", "NODE_TYPE_METHOD",
		"NODE_TYPE_FIELD", "NODE_TYPE_VARIABLE", "NODE_TYPE_CONSTANT",
	}
	for _, nt := range mustHaveNodes {
		if nodeTypes[nt] == 0 {
			t.Errorf("Missing node type: %s", nt)
		}
	}

	// Verify key edge types exist
	mustHaveEdges := []string{
		"EDGE_TYPE_CONTAINS", "EDGE_TYPE_DEFINES", "EDGE_TYPE_CALLS",
		"EDGE_TYPE_IMPORTS", "EDGE_TYPE_IMPLEMENTS",
	}
	for _, et := range mustHaveEdges {
		if edgeTypes[et] == 0 {
			t.Errorf("Missing edge type: %s", et)
		}
	}

	// Print summary for manual review
	totalPkgs := nodeTypes["NODE_TYPE_PACKAGE"]
	totalStructs := nodeTypes["NODE_TYPE_STRUCT"]
	totalIfaces := nodeTypes["NODE_TYPE_INTERFACE"]
	totalFuncs := nodeTypes["NODE_TYPE_FUNCTION"]
	totalMethods := nodeTypes["NODE_TYPE_METHOD"]
	totalImports := edgeTypes["EDGE_TYPE_IMPORTS"]
	totalImplements := edgeTypes["EDGE_TYPE_IMPLEMENTS"]

	t.Log("")
	t.Log("=== Summary ===")
	t.Logf("Packages: %d", totalPkgs)
	t.Logf("Structs: %d, Interfaces: %d", totalStructs, totalIfaces)
	t.Logf("Functions: %d, Methods: %d", totalFuncs, totalMethods)
	t.Logf("IMPORTS edges: %d", totalImports)
	t.Logf("IMPLEMENTS edges: %d", totalImplements)

	// Metrics check
	if result.Metrics != nil {
		fmt.Printf("\nMetrics: nodes=%d edges=%d files=%d\n",
			result.Metrics.TotalNodes, result.Metrics.TotalEdges, result.Metrics.TotalFiles)
	}
}
