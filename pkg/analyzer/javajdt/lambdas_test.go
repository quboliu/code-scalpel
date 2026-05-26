package javajdt

import (
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestParseCapturesLambdaCapturesFieldAndParameter(t *testing.T) {
	method := methodNodeWithRange("method:class:com.example.UserService.greet", "greet", 4, 10)
	method.Properties["parent_id"] = "class:com.example.UserService"
	nodes := []*irv1.Node{
		fieldNodeForSignature("field:class:com.example.UserService.logger", "logger", " : Logger", "class:com.example.UserService"),
		method,
		{
			Id:   "param:method:class:com.example.UserService.greet.name",
			Type: irv1.NodeType_NODE_TYPE_PARAMETER,
			Name: "name",
			Properties: map[string]string{
				"parent_id":  method.Id,
				"line_start": "4",
				"line_end":   "4",
			},
		},
	}
	source := []byte(`package com.example;

class UserService {
  String greet(String name) {
    java.util.function.Function<String, String> upper = s -> {
      logger.log(name);
      return s.toUpperCase();
    };
    return upper.apply(name);
  }
}`)

	edges := parseCaptures(source, nil, nodes)
	assertEdge(t, edges, method.Id, "field:class:com.example.UserService.logger", irv1.EdgeType_EDGE_TYPE_CAPTURES)
	assertEdge(t, edges, method.Id, "param:method:class:com.example.UserService.greet.name", irv1.EdgeType_EDGE_TYPE_CAPTURES)
	if countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_CAPTURES) != 2 {
		t.Fatalf("CAPTURES count = %d, want 2", countEdgesOfType(edges, irv1.EdgeType_EDGE_TYPE_CAPTURES))
	}
	for _, edge := range edges {
		if edge.Properties["provenance"] != "heuristic_java_lambda_capture" {
			t.Fatalf("provenance = %q, want heuristic_java_lambda_capture", edge.Properties["provenance"])
		}
	}
}

func TestParseCapturesSkipsLambdaParameter(t *testing.T) {
	method := methodNodeWithRange("method:class:com.example.UserService.greet", "greet", 2, 5)
	nodes := []*irv1.Node{
		method,
		{
			Id:   "param:method:class:com.example.UserService.greet.s",
			Type: irv1.NodeType_NODE_TYPE_PARAMETER,
			Name: "s",
			Properties: map[string]string{
				"parent_id": method.Id,
			},
		},
	}
	source := []byte(`class UserService {
  String greet(String name) {
    java.util.function.Function<String, String> upper = s -> s.toUpperCase();
  }
}`)

	edges := parseCaptures(source, nil, nodes)
	if len(edges) != 0 {
		t.Fatalf("len(edges) = %d, want 0: %#v", len(edges), edges)
	}
}
