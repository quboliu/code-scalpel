package javajdt

import (
	"strconv"
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestParseGenericBoundsSimple(t *testing.T) {
	nodes := []*irv1.Node{
		classNodeForHeuristic("class:com.example.UserService", "UserService", "<T extends Comparable<T>>"),
		typeParamNodeForSignature("typeparam:class:com.example.UserService.T", "T", "class:com.example.UserService"),
	}

	edges := parseGenericBounds(nodes)
	assertEdge(t, edges, "typeparam:class:com.example.UserService.T", "class:java.lang.Comparable", irv1.EdgeType_EDGE_TYPE_CONSTRAINS)
	if got := edges[0].Properties["provenance"]; got != "heuristic_java_generic_bound" {
		t.Fatalf("provenance = %q, want heuristic_java_generic_bound", got)
	}
}

func TestParseGenericBoundsMulti(t *testing.T) {
	nodes := []*irv1.Node{
		classNodeForHeuristic("class:com.example.Box", "Box", "<T extends Foo & Bar>"),
		typeParamNodeForSignature("typeparam:class:com.example.Box.T", "T", "class:com.example.Box"),
	}

	edges := parseGenericBounds(nodes)
	assertEdge(t, edges, "typeparam:class:com.example.Box.T", "class:Foo", irv1.EdgeType_EDGE_TYPE_CONSTRAINS)
	assertEdge(t, edges, "typeparam:class:com.example.Box.T", "class:Bar", irv1.EdgeType_EDGE_TYPE_CONSTRAINS)
	if countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_CONSTRAINS) != 2 {
		t.Fatalf("CONSTRAINS count = %d, want 2", countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_CONSTRAINS))
	}
}

func TestParseCastExprsBasic(t *testing.T) {
	method := methodNodeWithRange("method:class:com.example.UserService.greet", "greet", 3, 5)
	source := []byte("class UserService {\n  String greet(String name) {\n    Object o = (Object) name;\n  }\n}\n")

	edges := parseCastExprs(source, nil, []*irv1.Node{method})
	assertEdge(t, edges, method.Id, "class:java.lang.Object", irv1.EdgeType_EDGE_TYPE_TYPE_ASSERTS)
	assertEdge(t, edges, method.Id, "class:java.lang.Object", irv1.EdgeType_EDGE_TYPE_CONVERTS_TO)
	if len(edges) != 2 {
		t.Fatalf("len(edges) = %d, want 2", len(edges))
	}
	for _, edge := range edges {
		if edge.Properties["provenance"] != "heuristic_java_cast_regex" {
			t.Fatalf("provenance = %q, want heuristic_java_cast_regex", edge.Properties["provenance"])
		}
	}
}

func TestParseCastExprsLowercase(t *testing.T) {
	method := methodNodeWithRange("method:class:com.example.UserService.count", "count", 3, 5)
	source := []byte("class UserService {\n  int count(long x) {\n    int y = (int) x;\n  }\n}\n")

	edges := parseCastExprs(source, nil, []*irv1.Node{method})
	if len(edges) != 0 {
		t.Fatalf("len(edges) = %d, want 0", len(edges))
	}
}

func TestParseCastExprsEnclosingMethod(t *testing.T) {
	greet := methodNodeWithRange("method:class:com.example.UserService.greet", "greet", 3, 5)
	save := methodNodeWithRange("method:class:com.example.UserService.save", "save", 6, 8)
	source := []byte("class UserService {\n  String greet(String name) {\n    Object o = (Object) name;\n  }\n  void save(Object x) {\n  }\n}\n")

	edges := parseCastExprs(source, nil, []*irv1.Node{greet, save})
	for _, edge := range edges {
		if edge.SourceId != greet.Id {
			t.Fatalf("SourceId = %q, want %q", edge.SourceId, greet.Id)
		}
	}
}

func classNodeForHeuristic(id, name, detail string) *irv1.Node {
	return &irv1.Node{
		Id:   id,
		Type: irv1.NodeType_NODE_TYPE_CLASS,
		Name: name,
		Properties: map[string]string{
			"detail": detail,
		},
	}
}

func methodNodeWithRange(id, name string, start, end int) *irv1.Node {
	return &irv1.Node{
		Id:   id,
		Type: irv1.NodeType_NODE_TYPE_METHOD,
		Name: name,
		Properties: map[string]string{
			"line_start": strconv.Itoa(start),
			"line_end":   strconv.Itoa(end),
		},
	}
}
