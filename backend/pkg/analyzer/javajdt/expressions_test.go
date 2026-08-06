package javajdt

import (
	"strconv"
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestParseExpressionEdgesInstantiatesLaunchesReadsWrites(t *testing.T) {
	source := []byte(`package com.example;

public class UserService {
    private Logger logger;

    public void greet(String name) {
        UserService<String> svc = new UserService<>(new ConsoleLogger());
        StringBuilder sb = new StringBuilder("hello ");
        StringBuilder t = new StringBuilder(name);
        sb.append(name);
        new Thread(() -> logger.log(name)).start();
        logger.log(name);
        t.append(sb.toString());
    }
}
`)
	method := methodNodeForExpression("method:class:com.example.UserService.greet", "greet", 4, 11)
	nodes := []*irv1.Node{
		expressionClassNode("class:com.example.UserService", "UserService"),
		expressionClassNode("class:com.example.ConsoleLogger", "ConsoleLogger"),
		expressionInterfaceNode("iface:com.example.Logger", "Logger"),
		expressionFieldNode("field:class:com.example.UserService.logger", "logger", method.Properties["parent_id"]),
		method,
		expressionParamNode("param:method:com.example.UserService.greet.name", "name", method.Id),
		expressionVarNode("var:method:com.example.UserService.greet.svc", "svc", method.Id),
		expressionVarNode("var:method:com.example.UserService.greet.sb", "sb", method.Id),
		expressionVarNode("var:method:com.example.UserService.greet.t", "t", method.Id),
	}

	edges := parseExpressionEdges(source, fileLikeNode("file:com.example/UserService.java"), nodes)

	assertEdge(t, edges, method.Id, "class:com.example.UserService", irv1.EdgeType_EDGE_TYPE_INSTANTIATES)
	assertEdge(t, edges, method.Id, "class:com.example.ConsoleLogger", irv1.EdgeType_EDGE_TYPE_INSTANTIATES)
	assertEdge(t, edges, method.Id, "class:java.lang.StringBuilder", irv1.EdgeType_EDGE_TYPE_INSTANTIATES)
	assertEdge(t, edges, method.Id, "class:java.lang.Thread", irv1.EdgeType_EDGE_TYPE_LAUNCHES)
	assertEdge(t, edges, method.Id, "class:java.lang.Thread", irv1.EdgeType_EDGE_TYPE_INSTANTIATES)
	assertEdge(t, edges, method.Id, "field:class:com.example.UserService.logger", irv1.EdgeType_EDGE_TYPE_READS)
	assertEdge(t, edges, method.Id, "param:method:com.example.UserService.greet.name", irv1.EdgeType_EDGE_TYPE_READS)
	assertEdge(t, edges, method.Id, "var:method:com.example.UserService.greet.sb", irv1.EdgeType_EDGE_TYPE_WRITES)
	assertEdge(t, edges, method.Id, "var:method:com.example.UserService.greet.t", irv1.EdgeType_EDGE_TYPE_WRITES)
	assertEdge(t, edges, method.Id, "var:method:com.example.UserService.greet.svc", irv1.EdgeType_EDGE_TYPE_WRITES)
	assertEdge(t, edges, method.Id, "field:class:com.example.UserService.logger", irv1.EdgeType_EDGE_TYPE_READS)
	assertEdge(t, edges, method.Id, "iface:com.example.Logger", irv1.EdgeType_EDGE_TYPE_REFERENCES)

	if countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_INSTANTIATES) != 4 {
		t.Fatalf("INSTANTIATES = %d, want 4", countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_INSTANTIATES))
	}
	if countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_LAUNCHES) != 1 {
		t.Fatalf("LAUNCHES = %d, want 1", countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_LAUNCHES))
	}
	if countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_WRITES) != 3 {
		t.Fatalf("WRITES = %d, want 3", countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_WRITES))
	}
	if countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_READS) < 2 {
		t.Fatalf("READS = %d, want >=2", countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_READS))
	}
	if countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_REFERENCES) < 1 {
		t.Fatalf("REFERENCES = %d, want >=1", countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_REFERENCES))
	}

	for _, edge := range edges {
		switch edge.Type {
		case irv1.EdgeType_EDGE_TYPE_INSTANTIATES:
			assertExpressionProvenance(t, edge, "heuristic_java_new_expr")
		case irv1.EdgeType_EDGE_TYPE_LAUNCHES:
			assertExpressionProvenance(t, edge, "heuristic_java_thread_launch")
		case irv1.EdgeType_EDGE_TYPE_READS, irv1.EdgeType_EDGE_TYPE_WRITES:
			assertExpressionProvenance(t, edge, "heuristic_java_data_flow_regex")
		case irv1.EdgeType_EDGE_TYPE_REFERENCES:
			assertExpressionProvenance(t, edge, "heuristic_java_type_ref_fallback")
		}
	}
}

func TestParseExpressionReferencesDedupeByMethodTarget(t *testing.T) {
	source := []byte(`package com.example;

class UserService {
    public void greet() {
        Logger logger;
        Logger again;
    }
}
`)
	method := methodNodeForExpression("method:class:com.example.UserService.greet", "greet", 4, 7)
	nodes := []*irv1.Node{
		expressionClassNode("class:com.example.UserService", "UserService"),
		expressionInterfaceNode("iface:com.example.Logger", "Logger"),
		method,
	}

	edges := parseExpressionEdges(source, fileLikeNode("file:com.example/UserService.java"), nodes)
	refCount := countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_REFERENCES)
	if refCount != 1 {
		t.Fatalf("REFERENCE dedupe count = %d, want 1", refCount)
	}
	assertEdge(t, edges, method.Id, "iface:com.example.Logger", irv1.EdgeType_EDGE_TYPE_REFERENCES)
}

func assertExpressionProvenance(t *testing.T, edge *irv1.Edge, want string) {
	t.Helper()
	if got := edge.Properties["provenance"]; got != want {
		t.Fatalf("edge[%s -> %s] provenance=%q, want=%q", edge.SourceId, edge.TargetId, got, want)
	}
}

func expressionClassNode(id, name string) *irv1.Node {
	return &irv1.Node{
		Id:            id,
		Type:          irv1.NodeType_NODE_TYPE_CLASS,
		Name:          name,
		QualifiedName: "com.example." + name,
	}
}

func expressionInterfaceNode(id, name string) *irv1.Node {
	return &irv1.Node{
		Id:            id,
		Type:          irv1.NodeType_NODE_TYPE_INTERFACE,
		Name:          name,
		QualifiedName: "com.example." + name,
	}
}

func methodNodeForExpression(id, name string, lineStart, lineEnd int) *irv1.Node {
	return &irv1.Node{
		Id:   id,
		Type: irv1.NodeType_NODE_TYPE_METHOD,
		Name: name,
		Properties: map[string]string{
			"line_start":   strconv.Itoa(lineStart),
			"line_end":     strconv.Itoa(lineEnd),
			"parent_id":    "class:com.example.UserService",
			"column_start": "1",
		},
	}
}

func expressionFieldNode(id, name, parentType string) *irv1.Node {
	return &irv1.Node{
		Id:            id,
		Type:          irv1.NodeType_NODE_TYPE_FIELD,
		Name:          name,
		QualifiedName: "class:" + parentType + "." + name,
		Properties: map[string]string{
			"parent_id": parentType,
		},
	}
}

func expressionParamNode(id, name, parentID string) *irv1.Node {
	return &irv1.Node{
		Id:   id,
		Type: irv1.NodeType_NODE_TYPE_PARAMETER,
		Name: name,
		Properties: map[string]string{
			"parent_id": parentID,
		},
	}
}

func expressionVarNode(id, name, parentID string) *irv1.Node {
	return &irv1.Node{
		Id:   id,
		Type: irv1.NodeType_NODE_TYPE_VARIABLE,
		Name: name,
		Properties: map[string]string{
			"parent_id": parentID,
		},
	}
}

func fileLikeNode(id string) *irv1.Node {
	return &irv1.Node{
		Id:   id,
		Type: irv1.NodeType_NODE_TYPE_FILE,
	}
}
