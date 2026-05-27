package rustanalyzer

import (
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestParseMethodSignaturesSkipsReceivers(t *testing.T) {
	nodes := []*irv1.Node{
		rustSignatureNode("struct:demo::User", "User", "demo::User", irv1.NodeType_NODE_TYPE_STRUCT, "", ""),
		rustSignatureNode("method:struct:demo::User.consume", "consume", "demo::User::consume", irv1.NodeType_NODE_TYPE_METHOD, "struct:demo::User", "fn(self) -> Self"),
		rustSignatureNode("method:struct:demo::User.eq", "eq", "demo::User::eq", irv1.NodeType_NODE_TYPE_METHOD, "struct:demo::User", "fn(&self, other: &Self) -> bool"),
		rustSignatureNode("method:struct:demo::User.rename", "rename", "demo::User::rename", irv1.NodeType_NODE_TYPE_METHOD, "struct:demo::User", "fn(&mut self, name: String) -> ()"),
		rustSignatureNode("method:struct:demo::User.boxed", "boxed", "demo::User::boxed", irv1.NodeType_NODE_TYPE_METHOD, "struct:demo::User", "fn(self: Box<Self>, id: u64) -> Self"),
	}

	edges := parseMethodSignatures(nodes)

	assertRustEdge(t, edges, "method:struct:demo::User.consume", "struct:demo::User", irv1.EdgeType_EDGE_TYPE_RETURNS)
	assertRustEdge(t, edges, "method:struct:demo::User.eq", "struct:demo::User", irv1.EdgeType_EDGE_TYPE_ACCEPTS)
	assertRustEdge(t, edges, "method:struct:demo::User.eq", "primitive:bool", irv1.EdgeType_EDGE_TYPE_RETURNS)
	assertRustEdge(t, edges, "method:struct:demo::User.rename", "class:String", irv1.EdgeType_EDGE_TYPE_ACCEPTS)
	assertRustEdge(t, edges, "method:struct:demo::User.boxed", "primitive:u64", irv1.EdgeType_EDGE_TYPE_ACCEPTS)
	if got := countRustEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_ACCEPTS); got != 3 {
		t.Fatalf("ACCEPTS count = %d, want 3: %#v", got, edges)
	}
}

func TestParseMethodSignaturesGenericFunction(t *testing.T) {
	nodes := []*irv1.Node{
		rustSignatureNode("fn:demo::clone_one", "clone_one", "demo::clone_one", irv1.NodeType_NODE_TYPE_FUNCTION, "", "fn<T: Clone>(x: T) -> T"),
		rustSignatureNode("typeparam:fn:demo::clone_one::T", "T", "demo::clone_one::T", irv1.NodeType_NODE_TYPE_TYPE_PARAM, "fn:demo::clone_one", ""),
	}

	edges := parseMethodSignatures(nodes)

	assertRustEdge(t, edges, "fn:demo::clone_one", "typeparam:fn:demo::clone_one::T", irv1.EdgeType_EDGE_TYPE_ACCEPTS)
	assertRustEdge(t, edges, "fn:demo::clone_one", "typeparam:fn:demo::clone_one::T", irv1.EdgeType_EDGE_TYPE_RETURNS)
}

func TestParseFieldSignatures(t *testing.T) {
	nodes := []*irv1.Node{
		rustSignatureNode("struct:demo::User", "User", "demo::User", irv1.NodeType_NODE_TYPE_STRUCT, "", ""),
		rustSignatureNode("field:struct:demo::User.id", "id", "demo::User::id", irv1.NodeType_NODE_TYPE_FIELD, "struct:demo::User", ": u64"),
		rustSignatureNode("field:struct:demo::User.children", "children", "demo::User::children", irv1.NodeType_NODE_TYPE_FIELD, "struct:demo::User", "Vec<User>"),
		rustSignatureNode("field:struct:demo::User.handler", "handler", "demo::User::handler", irv1.NodeType_NODE_TYPE_FIELD, "struct:demo::User", "Box<dyn Greeter>"),
	}

	edges := parseFieldSignatures(nodes)

	assertRustEdge(t, edges, "field:struct:demo::User.id", "primitive:u64", irv1.EdgeType_EDGE_TYPE_FIELD_OF_TYPE)
	assertRustEdge(t, edges, "field:struct:demo::User.children", "class:Vec", irv1.EdgeType_EDGE_TYPE_FIELD_OF_TYPE)
	assertRustEdge(t, edges, "field:struct:demo::User.handler", "class:Box", irv1.EdgeType_EDGE_TYPE_FIELD_OF_TYPE)
}

func TestParseSignaturesSkipsEmptyDetail(t *testing.T) {
	nodes := []*irv1.Node{
		rustSignatureNode("fn:demo::empty", "empty", "demo::empty", irv1.NodeType_NODE_TYPE_FUNCTION, "", ""),
		rustSignatureNode("field:struct:demo::User.empty", "empty", "demo::User::empty", irv1.NodeType_NODE_TYPE_FIELD, "struct:demo::User", ""),
	}

	if edges := parseMethodSignatures(nodes); len(edges) != 0 {
		t.Fatalf("parseMethodSignatures() len = %d, want 0: %#v", len(edges), edges)
	}
	if edges := parseFieldSignatures(nodes); len(edges) != 0 {
		t.Fatalf("parseFieldSignatures() len = %d, want 0: %#v", len(edges), edges)
	}
}

func rustSignatureNode(id, name, qname string, nodeType irv1.NodeType, parentID, detail string) *irv1.Node {
	node := rustTestNode(id, name, qname, nodeType, parentID)
	node.Properties["module"] = "demo"
	node.Properties["file_path"] = "/workspace/src/lib.rs"
	if detail != "" {
		node.Properties["detail"] = detail
	}
	return node
}

func countRustEdgesOfType(edges []*irv1.Edge, edgeType irv1.EdgeType) int {
	count := 0
	for _, edge := range edges {
		if edge.Type == edgeType {
			count++
		}
	}
	return count
}
