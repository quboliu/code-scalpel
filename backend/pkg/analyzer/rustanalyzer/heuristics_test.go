package rustanalyzer

import (
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestParseGenericBounds(t *testing.T) {
	nodes := []*irv1.Node{
		rustTestNode("trait:demo::LocalBound", "LocalBound", "demo::LocalBound", irv1.NodeType_NODE_TYPE_INTERFACE, ""),
		rustTestNode("typeparam:struct:demo::Holder::T", "T", "demo::Holder::T", irv1.NodeType_NODE_TYPE_TYPE_PARAM, "struct:demo::Holder"),
		rustTestNode("typeparam:fn:demo::build::U", "U", "demo::build::U", irv1.NodeType_NODE_TYPE_TYPE_PARAM, "fn:demo::build"),
		rustTestNode("typeparam:fn:demo::build::V", "V", "demo::build::V", irv1.NodeType_NODE_TYPE_TYPE_PARAM, "fn:demo::build"),
	}
	source := []byte(`
pub struct Holder<T: LocalBound + Clone> { value: T }
pub fn build<U, V>(input: U) -> V
where U: LocalBound + Send, V: crate::LocalBound + 'static {
    todo!()
}
`)

	edges := parseGenericBounds(source, nodes)

	assertRustEdge(t, edges, "typeparam:struct:demo::Holder::T", "trait:demo::LocalBound", irv1.EdgeType_EDGE_TYPE_CONSTRAINS)
	assertRustEdge(t, edges, "typeparam:struct:demo::Holder::T", "class:Clone", irv1.EdgeType_EDGE_TYPE_CONSTRAINS)
	assertRustEdge(t, edges, "typeparam:fn:demo::build::U", "trait:demo::LocalBound", irv1.EdgeType_EDGE_TYPE_CONSTRAINS)
	assertRustEdge(t, edges, "typeparam:fn:demo::build::U", "class:Send", irv1.EdgeType_EDGE_TYPE_CONSTRAINS)
	assertRustEdge(t, edges, "typeparam:fn:demo::build::V", "trait:demo::LocalBound", irv1.EdgeType_EDGE_TYPE_CONSTRAINS)
}

func TestParseTypeAssertions(t *testing.T) {
	file := rustTestFileNode()
	nodes := []*irv1.Node{
		rustTestNode("struct:demo::User", "User", "demo::User", irv1.NodeType_NODE_TYPE_STRUCT, ""),
	}
	source := []byte(`
let a = value as u64;
let b = raw as User;
let c = ptr as crate::User;
`)

	edges := parseTypeAssertions(source, file, nodes)

	assertRustEdge(t, edges, file.Id, "primitive:u64", irv1.EdgeType_EDGE_TYPE_TYPE_ASSERTS)
	assertRustEdge(t, edges, file.Id, "struct:demo::User", irv1.EdgeType_EDGE_TYPE_TYPE_ASSERTS)
	assertRustEdgeProperty(t, edges, file.Id, "struct:demo::User", "provenance", "heuristic_rust_as_regex")
}

func TestParseConversions(t *testing.T) {
	file := rustTestFileNode()
	nodes := []*irv1.Node{
		rustTestNode("struct:demo::User", "User", "demo::User", irv1.NodeType_NODE_TYPE_STRUCT, ""),
		rustTestNode("enum:demo::Role", "Role", "demo::Role", irv1.NodeType_NODE_TYPE_ENUM, ""),
	}
	source := []byte(`
let a: User = raw.into();
let b = User::from(raw);
let c = crate::Role::from(raw);
let d = External::from(raw);
`)

	edges := parseConversions(source, file, nodes)

	assertRustEdge(t, edges, file.Id, "convert:into", irv1.EdgeType_EDGE_TYPE_CONVERTS_TO)
	assertRustEdge(t, edges, file.Id, "struct:demo::User", irv1.EdgeType_EDGE_TYPE_CONVERTS_TO)
	assertRustEdge(t, edges, file.Id, "enum:demo::Role", irv1.EdgeType_EDGE_TYPE_CONVERTS_TO)
	assertRustEdge(t, edges, file.Id, "class:External", irv1.EdgeType_EDGE_TYPE_CONVERTS_TO)
	assertRustEdgeProperty(t, edges, file.Id, "convert:into", "provenance", "heuristic_rust_into_regex")
}
