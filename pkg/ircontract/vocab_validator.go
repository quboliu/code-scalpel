package ircontract

import (
	"fmt"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

var (
	validNodeTypes = buildValidNodeTypes()
	validEdgeTypes = buildValidEdgeTypes()
)

func buildValidNodeTypes() map[irv1.NodeType]struct{} {
	result := make(map[irv1.NodeType]struct{}, len(irv1.NodeType_name))
	for v, name := range irv1.NodeType_name {
		if name == "" || name == "NODE_TYPE_UNSPECIFIED" {
			continue
		}
		result[irv1.NodeType(v)] = struct{}{}
	}
	return result
}

func buildValidEdgeTypes() map[irv1.EdgeType]struct{} {
	result := make(map[irv1.EdgeType]struct{}, len(irv1.EdgeType_name))
	for v, name := range irv1.EdgeType_name {
		if name == "" || name == "EDGE_TYPE_UNSPECIFIED" {
			continue
		}
		result[irv1.EdgeType(v)] = struct{}{}
	}
	return result
}

func ValidateNodeType(nodeType irv1.NodeType) error {
	if _, ok := validNodeTypes[nodeType]; !ok {
		return fmt.Errorf("unsupported NodeType: %d", nodeType)
	}
	return nil
}

// Deprecated: use ValidateEdgeWithEndpoints.
func ValidateEdgeType(edgeType irv1.EdgeType) error {
	if _, ok := validEdgeTypes[edgeType]; !ok {
		return fmt.Errorf("unsupported EdgeType: %d", edgeType)
	}
	return nil
}
