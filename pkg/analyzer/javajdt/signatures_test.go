package javajdt

import (
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestParseMethodSignaturesAccepts(t *testing.T) {
	nodes := []*irv1.Node{
		methodNodeForSignature("method:class:com.example.UserService.UserService", "UserService", "(Logger)", "class:com.example.UserService"),
		methodNodeForSignature("method:class:com.example.UserService.greet", "greet", "(String, int) : void", "class:com.example.UserService"),
		methodNodeForSignature("method:class:com.example.UserService.save", "save", "(T) : T", "class:com.example.UserService"),
		methodNodeForSignature("method:class:com.example.UserService.empty", "empty", "() : void", "class:com.example.UserService"),
		typeParamNodeForSignature("typeparam:class:com.example.UserService.T", "T", "class:com.example.UserService"),
	}

	edges := parseMethodSignatures(nodes)
	assertEdge(t, edges, "method:class:com.example.UserService.UserService", "class:Logger", irv1.EdgeType_EDGE_TYPE_ACCEPTS)
	assertEdge(t, edges, "method:class:com.example.UserService.greet", "class:java.lang.String", irv1.EdgeType_EDGE_TYPE_ACCEPTS)
	assertEdge(t, edges, "method:class:com.example.UserService.greet", "primitive:int", irv1.EdgeType_EDGE_TYPE_ACCEPTS)
	assertEdge(t, edges, "method:class:com.example.UserService.save", "typeparam:class:com.example.UserService.T", irv1.EdgeType_EDGE_TYPE_ACCEPTS)
	if countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_ACCEPTS) != 4 {
		t.Fatalf("ACCEPTS count = %d, want 4", countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_ACCEPTS))
	}
}

func TestParseMethodSignaturesReturns(t *testing.T) {
	nodes := []*irv1.Node{
		methodNodeForSignature("method:class:com.example.UserService.save", "save", "(T) : T", "class:com.example.UserService"),
		methodNodeForSignature("method:class:com.example.UserService.noop", "noop", "() : void", "class:com.example.UserService"),
		methodNodeForSignature("method:class:com.example.UserService.list", "list", "() : List<String>", "class:com.example.UserService"),
		methodNodeForSignature("method:class:com.example.UserService.names", "names", "() : String[]", "class:com.example.UserService"),
		typeParamNodeForSignature("typeparam:class:com.example.UserService.T", "T", "class:com.example.UserService"),
	}

	edges := parseMethodSignatures(nodes)
	assertEdge(t, edges, "method:class:com.example.UserService.save", "typeparam:class:com.example.UserService.T", irv1.EdgeType_EDGE_TYPE_RETURNS)
	assertEdge(t, edges, "method:class:com.example.UserService.list", "class:java.util.List", irv1.EdgeType_EDGE_TYPE_RETURNS)
	assertEdge(t, edges, "method:class:com.example.UserService.names", "class:java.lang.String", irv1.EdgeType_EDGE_TYPE_RETURNS)
	if countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_RETURNS) != 3 {
		t.Fatalf("RETURNS count = %d, want 3", countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_RETURNS))
	}
}

func TestParseMethodSignaturesPanicsWith(t *testing.T) {
	nodes := []*irv1.Node{
		methodNodeForSignature("method:class:com.example.UserService.save", "save", "(T) : T throws RuntimeException", "class:com.example.UserService"),
		methodNodeForSignature("method:class:com.example.UserService.load", "load", "() : String throws IOException, SQLException", "class:com.example.UserService"),
		methodNodeForSignature("method:class:com.example.UserService.greet", "greet", "(String) : String", "class:com.example.UserService"),
	}

	edges := parseMethodSignatures(nodes)
	assertEdge(t, edges, "method:class:com.example.UserService.save", "class:java.lang.RuntimeException", irv1.EdgeType_EDGE_TYPE_PANICS_WITH)
	assertEdge(t, edges, "method:class:com.example.UserService.load", "class:IOException", irv1.EdgeType_EDGE_TYPE_PANICS_WITH)
	assertEdge(t, edges, "method:class:com.example.UserService.load", "class:SQLException", irv1.EdgeType_EDGE_TYPE_PANICS_WITH)
	if countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_PANICS_WITH) != 3 {
		t.Fatalf("PANICS_WITH count = %d, want 3", countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_PANICS_WITH))
	}
}

func TestParseFieldSignaturesFieldOfType(t *testing.T) {
	nodes := []*irv1.Node{
		fieldNodeForSignature("field:class:com.example.UserService.logger", "logger", " : Logger", "class:com.example.UserService"),
		fieldNodeForSignature("field:class:com.example.UserService.names", "names", " : List<String>", "class:com.example.UserService"),
		fieldNodeForSignature("field:class:com.example.UserService.empty", "empty", "", "class:com.example.UserService"),
	}

	edges := parseFieldSignatures(nodes)
	assertEdge(t, edges, "field:class:com.example.UserService.logger", "class:Logger", irv1.EdgeType_EDGE_TYPE_FIELD_OF_TYPE)
	assertEdge(t, edges, "field:class:com.example.UserService.names", "class:java.util.List", irv1.EdgeType_EDGE_TYPE_FIELD_OF_TYPE)
	if countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_FIELD_OF_TYPE) != 2 {
		t.Fatalf("FIELD_OF_TYPE count = %d, want 2", countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_FIELD_OF_TYPE))
	}
}

func TestSplitParamTypesGenericBalance(t *testing.T) {
	got := splitParamTypes("Map<K, V>, String, List<Map<String, Integer>> values")
	want := []string{"Map<K, V>", "String", "List<Map<String, Integer>>"}
	if len(got) != len(want) {
		t.Fatalf("len(splitParamTypes) = %d, want %d: %#v", len(got), len(want), got)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("splitParamTypes[%d] = %q, want %q", i, got[i], want[i])
		}
	}
}

func TestCanonicalTypeID(t *testing.T) {
	tests := map[string]string{
		"String":       "class:java.lang.String",
		"Logger":       "class:Logger",
		"int":          "primitive:int",
		"List<String>": "class:java.util.List",
		"String[]":     "class:java.lang.String",
	}
	for raw, want := range tests {
		if got := canonicalTypeID(raw); got != want {
			t.Fatalf("canonicalTypeID(%q) = %q, want %q", raw, got, want)
		}
	}
}

func methodNodeForSignature(id, name, detail, parentID string) *irv1.Node {
	return &irv1.Node{
		Id:   id,
		Type: irv1.NodeType_NODE_TYPE_METHOD,
		Name: name,
		Properties: map[string]string{
			"detail":    detail,
			"parent_id": parentID,
		},
	}
}

func fieldNodeForSignature(id, name, detail, parentID string) *irv1.Node {
	return &irv1.Node{
		Id:   id,
		Type: irv1.NodeType_NODE_TYPE_FIELD,
		Name: name,
		Properties: map[string]string{
			"detail":    detail,
			"parent_id": parentID,
		},
	}
}

func typeParamNodeForSignature(id, name, parentID string) *irv1.Node {
	return &irv1.Node{
		Id:   id,
		Type: irv1.NodeType_NODE_TYPE_TYPE_PARAM,
		Name: name,
		Properties: map[string]string{
			"parent_id": parentID,
		},
	}
}

func countEdgesOfType(edges []*irv1.Edge, edgeType irv1.EdgeType) int {
	count := 0
	for _, edge := range edges {
		if edge.Type == edgeType {
			count++
		}
	}
	return count
}
