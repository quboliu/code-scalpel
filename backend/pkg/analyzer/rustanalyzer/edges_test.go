package rustanalyzer

import (
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestContainsEdgesFromParentID(t *testing.T) {
	file := rustTestFileNode()
	nodes := []*irv1.Node{
		rustTestNode("mod:demo::models", "models", "demo::models", irv1.NodeType_NODE_TYPE_MODULE, ""),
		rustTestNode("mod:demo::models::nested", "nested", "demo::models::nested", irv1.NodeType_NODE_TYPE_MODULE, "mod:demo::models"),
		rustTestNode("struct:demo::User", "User", "demo::User", irv1.NodeType_NODE_TYPE_STRUCT, ""),
		rustTestNode("field:struct:demo::User.name", "name", "demo::User::name", irv1.NodeType_NODE_TYPE_FIELD, "struct:demo::User"),
		rustTestNode("method:struct:demo::User.display", "display", "demo::User::display", irv1.NodeType_NODE_TYPE_METHOD, "struct:demo::User"),
		rustTestNode("typeparam:struct:demo::User::T", "T", "demo::User::T", irv1.NodeType_NODE_TYPE_TYPE_PARAM, "struct:demo::User"),
		rustTestNode("enum:demo::Role", "Role", "demo::Role", irv1.NodeType_NODE_TYPE_ENUM, ""),
		rustEnumMemberNode("const:enum:demo::Role.Admin", "Admin", "demo::Role::Admin", "enum:demo::Role"),
		rustTestNode("fn:demo::make_user", "make_user", "demo::make_user", irv1.NodeType_NODE_TYPE_FUNCTION, ""),
	}

	edges := containsEdges(nodes, file)

	assertRustEdge(t, edges, file.Id, "mod:demo::models", irv1.EdgeType_EDGE_TYPE_CONTAINS)
	assertRustEdge(t, edges, "mod:demo::models", "mod:demo::models::nested", irv1.EdgeType_EDGE_TYPE_CONTAINS)
	assertRustEdge(t, edges, "struct:demo::User", "field:struct:demo::User.name", irv1.EdgeType_EDGE_TYPE_CONTAINS)
	assertRustEdge(t, edges, "struct:demo::User", "method:struct:demo::User.display", irv1.EdgeType_EDGE_TYPE_CONTAINS)
	assertRustEdge(t, edges, "struct:demo::User", "typeparam:struct:demo::User::T", irv1.EdgeType_EDGE_TYPE_CONTAINS)
	assertRustEdge(t, edges, "enum:demo::Role", "const:enum:demo::Role.Admin", irv1.EdgeType_EDGE_TYPE_CONTAINS)
	assertNoRustEdge(t, edges, file.Id, "fn:demo::make_user", irv1.EdgeType_EDGE_TYPE_CONTAINS)
}

func TestDeclaresEdgesFromTopLevelNodes(t *testing.T) {
	file := rustTestFileNode()
	nodes := []*irv1.Node{
		rustTestNode("mod:demo::models", "models", "demo::models", irv1.NodeType_NODE_TYPE_MODULE, ""),
		rustTestNode("struct:demo::User", "User", "demo::User", irv1.NodeType_NODE_TYPE_STRUCT, ""),
		rustTestNode("enum:demo::Role", "Role", "demo::Role", irv1.NodeType_NODE_TYPE_ENUM, ""),
		rustTestNode("trait:demo::Greeter", "Greeter", "demo::Greeter", irv1.NodeType_NODE_TYPE_INTERFACE, ""),
		rustTestNode("fn:demo::make_user", "make_user", "demo::make_user", irv1.NodeType_NODE_TYPE_FUNCTION, ""),
		rustTestNode("method:trait:demo::Greeter.greet", "greet", "demo::Greeter::greet", irv1.NodeType_NODE_TYPE_METHOD, "trait:demo::Greeter"),
	}

	edges := declaresEdges(nodes, file)

	assertRustEdge(t, edges, file.Id, "struct:demo::User", irv1.EdgeType_EDGE_TYPE_DECLARES)
	assertRustEdge(t, edges, file.Id, "enum:demo::Role", irv1.EdgeType_EDGE_TYPE_DECLARES)
	assertRustEdge(t, edges, file.Id, "trait:demo::Greeter", irv1.EdgeType_EDGE_TYPE_DECLARES)
	assertRustEdge(t, edges, file.Id, "fn:demo::make_user", irv1.EdgeType_EDGE_TYPE_DECLARES)
	assertNoRustEdge(t, edges, file.Id, "mod:demo::models", irv1.EdgeType_EDGE_TYPE_DECLARES)
	assertNoRustEdge(t, edges, file.Id, "method:trait:demo::Greeter.greet", irv1.EdgeType_EDGE_TYPE_DECLARES)
}

func TestImplementsAndExtendsEdgesResolveLocalTargets(t *testing.T) {
	file := rustTestFileNode()
	nodes := []*irv1.Node{
		rustTestNode("struct:demo::User", "User", "demo::User", irv1.NodeType_NODE_TYPE_STRUCT, ""),
		rustTestNode("trait:demo::Greeter", "Greeter", "demo::Greeter", irv1.NodeType_NODE_TYPE_INTERFACE, ""),
		rustTestNode("trait:demo::BaseGreeter", "BaseGreeter", "demo::BaseGreeter", irv1.NodeType_NODE_TYPE_INTERFACE, ""),
	}
	contents := []byte(`
impl<T> Greeter<T> for User<T> {}
pub trait Greeter: BaseGreeter + ExternalTrait {
}
`)

	implEdges := implementsEdges(contents, file, nodes)
	extends := extendsEdges(contents, file, nodes)

	assertRustEdge(t, implEdges, "struct:demo::User", "trait:demo::Greeter", irv1.EdgeType_EDGE_TYPE_IMPLEMENTS)
	assertRustEdgeProperty(t, implEdges, "struct:demo::User", "trait:demo::Greeter", "is_external", "false")
	assertRustEdge(t, extends, "trait:demo::Greeter", "trait:demo::BaseGreeter", irv1.EdgeType_EDGE_TYPE_EXTENDS)
	assertRustEdgeProperty(t, extends, "trait:demo::Greeter", "trait:demo::BaseGreeter", "is_external", "false")
	assertRustEdge(t, extends, "trait:demo::Greeter", "class:ExternalTrait", irv1.EdgeType_EDGE_TYPE_EXTENDS)
	assertRustEdgeProperty(t, extends, "trait:demo::Greeter", "class:ExternalTrait", "is_external", "true")
}

func rustTestFileNode() *irv1.Node {
	return &irv1.Node{
		Id:            "file:/workspace/src/lib.rs",
		Type:          irv1.NodeType_NODE_TYPE_FILE,
		Name:          "lib.rs",
		QualifiedName: "src/lib.rs",
		Properties: map[string]string{
			"crate": "demo",
		},
	}
}

func rustTestNode(id, name, qname string, nodeType irv1.NodeType, parentID string) *irv1.Node {
	props := map[string]string{}
	if parentID != "" {
		props["parent_id"] = parentID
	}
	return &irv1.Node{
		Id:            id,
		Name:          name,
		QualifiedName: qname,
		Type:          nodeType,
		Properties:    props,
	}
}

func rustEnumMemberNode(id, name, qname, parentID string) *irv1.Node {
	node := rustTestNode(id, name, qname, irv1.NodeType_NODE_TYPE_CONSTANT, parentID)
	node.Properties["is_enum_member"] = "true"
	return node
}

func assertRustEdge(t *testing.T, edges []*irv1.Edge, sourceID, targetID string, edgeType irv1.EdgeType) {
	t.Helper()
	for _, edge := range edges {
		if edge.SourceId == sourceID && edge.TargetId == targetID && edge.Type == edgeType {
			if edge.Properties["provenance"] == "" {
				t.Fatalf("edge %s -> %s %s missing provenance", sourceID, targetID, edgeType)
			}
			return
		}
	}
	t.Fatalf("missing edge %s -> %s %s in %+v", sourceID, targetID, edgeType, edges)
}

func assertNoRustEdge(t *testing.T, edges []*irv1.Edge, sourceID, targetID string, edgeType irv1.EdgeType) {
	t.Helper()
	for _, edge := range edges {
		if edge.SourceId == sourceID && edge.TargetId == targetID && edge.Type == edgeType {
			t.Fatalf("unexpected edge %s -> %s %s", sourceID, targetID, edgeType)
		}
	}
}

func assertRustEdgeProperty(t *testing.T, edges []*irv1.Edge, sourceID, targetID, key, want string) {
	t.Helper()
	for _, edge := range edges {
		if edge.SourceId == sourceID && edge.TargetId == targetID {
			if got := edge.Properties[key]; got != want {
				t.Fatalf("edge %s -> %s property %s = %q, want %q", sourceID, targetID, key, got, want)
			}
			return
		}
	}
	t.Fatalf("missing edge %s -> %s", sourceID, targetID)
}
