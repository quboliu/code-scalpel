package rustanalyzer

import (
	"context"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/lsp"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestFetchRustOutgoingCalls(t *testing.T) {
	mockCmd, _ := writeMockLSPCommand(t)
	client, err := lsp.NewClient(mockCmd, nil)
	if err != nil {
		t.Fatalf("NewClient() error = %v", err)
	}
	defer func() { _ = client.Close() }()

	rustFile := "/workspace/src/lib.rs"
	source := &irv1.Node{
		Id:   "fn:demo::caller",
		Type: irv1.NodeType_NODE_TYPE_FUNCTION,
		Name: "caller",
		Properties: map[string]string{
			"file_path":    rustFile,
			"line_start":   "5",
			"column_start": "1",
			"module":       "demo",
		},
	}
	target := &irv1.Node{
		Id:   "fn:demo::make_user",
		Type: irv1.NodeType_NODE_TYPE_FUNCTION,
		Name: "make_user",
		Properties: map[string]string{
			"file_path":    rustFile,
			"line_start":   "24",
			"column_start": "1",
			"module":       "demo",
		},
	}
	indexRustCallHierarchyTargets([]*irv1.Node{source, target})

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	edges, err := fetchRustOutgoingCalls(ctx, client, rustFile, source, 4, 0)
	if err != nil {
		t.Fatalf("fetchRustOutgoingCalls() error = %v", err)
	}

	assertRustEdge(t, edges, source.Id, target.Id, irv1.EdgeType_EDGE_TYPE_CALLS)
	assertRustEdge(t, edges, source.Id, "extern_fn:println!", irv1.EdgeType_EDGE_TYPE_CALLS)
	assertRustEdgeProperty(t, edges, source.Id, target.Id, "is_external", "false")
	assertRustEdgeProperty(t, edges, source.Id, "extern_fn:println!", "is_external", "true")
}
