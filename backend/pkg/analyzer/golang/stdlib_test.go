package golang

import (
	"context"
	"os"
	"testing"
)

// TestAnalyzeGoStdlib analyzes the Go 1.23 standard library source tree
// to verify the analyzer handles the special GOROOT layout, tolerates
// package-level errors, and produces meaningful results.
func TestAnalyzeGoStdlib(t *testing.T) {
	rootDir := "/tmp/go-test-126/go-go1.23.6"
	if _, err := os.Stat(rootDir + "/src/go.mod"); err != nil {
		t.Skipf("Go 1.23.6 source not at %s — run: unzip /tmp/go-1.23.6.zip -d /tmp/go-test-126/", rootDir)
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

	t.Logf("=== Go Standard Library (1.23.6) Analysis ===")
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

	// Go stdlib should have substantial content
	if len(result.Nodes) < 10000 {
		t.Errorf("Expected >10000 nodes for Go stdlib, got %d", len(result.Nodes))
	}

	// Verify key types
	for _, nt := range []string{
		"NODE_TYPE_PACKAGE", "NODE_TYPE_FILE", "NODE_TYPE_STRUCT",
		"NODE_TYPE_INTERFACE", "NODE_TYPE_FUNCTION", "NODE_TYPE_METHOD",
	} {
		if nodeTypes[nt] == 0 {
			t.Errorf("Missing node type: %s", nt)
		}
	}
	for _, et := range []string{
		"EDGE_TYPE_CONTAINS", "EDGE_TYPE_CALLS", "EDGE_TYPE_IMPORTS",
		"EDGE_TYPE_IMPLEMENTS",
	} {
		if edgeTypes[et] == 0 {
			t.Errorf("Missing edge type: %s", et)
		}
	}

	t.Log("\n=== Summary ===")
	t.Logf("Packages: %d, Files: %d", nodeTypes["NODE_TYPE_PACKAGE"], nodeTypes["NODE_TYPE_FILE"])
	t.Logf("Structs: %d, Interfaces: %d", nodeTypes["NODE_TYPE_STRUCT"], nodeTypes["NODE_TYPE_INTERFACE"])
	t.Logf("Functions: %d, Methods: %d", nodeTypes["NODE_TYPE_FUNCTION"], nodeTypes["NODE_TYPE_METHOD"])
	t.Logf("IMPORTS: %d, IMPLEMENTS: %d", edgeTypes["EDGE_TYPE_IMPORTS"], edgeTypes["EDGE_TYPE_IMPLEMENTS"])
}
