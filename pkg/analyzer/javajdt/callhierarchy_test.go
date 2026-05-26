package javajdt

import (
	"context"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/lsp"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestFetchOutgoingCalls(t *testing.T) {
	mockCmd := writeMockLSPCommand(t)
	client, err := lsp.NewClient(mockCmd, nil)
	if err != nil {
		t.Fatalf("NewClient() error = %v", err)
	}
	defer func() { _ = client.Close() }()

	method := &irv1.Node{
		Id:   "method:class:com.example.UserService.greet",
		Type: irv1.NodeType_NODE_TYPE_METHOD,
		Name: "greet",
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	edges, err := fetchOutgoingCalls(ctx, client, "/workspace/com/example/UserService.java", method, 25, 16)
	if err != nil {
		t.Fatalf("fetchOutgoingCalls() error = %v", err)
	}
	if len(edges) != 2 {
		t.Fatalf("len(edges) = %d, want 2", len(edges))
	}
	assertEdge(t, edges, method.Id, "method:class:com.example.Logger.log", irv1.EdgeType_EDGE_TYPE_CALLS)
	assertEdge(t, edges, method.Id, "method:class:java.lang.System.currentTimeMillis", irv1.EdgeType_EDGE_TYPE_CALLS)

	local := edgeByTarget(edges, "method:class:com.example.Logger.log")
	if local.Properties["provenance"] != "static" || local.Properties["is_external"] != "false" {
		t.Fatalf("local call properties = %#v, want provenance=static is_external=false", local.Properties)
	}
	external := edgeByTarget(edges, "method:class:java.lang.System.currentTimeMillis")
	if external.Properties["provenance"] != "static" || external.Properties["is_external"] != "true" {
		t.Fatalf("external call properties = %#v, want provenance=static is_external=true", external.Properties)
	}
}
