package ircontract

import (
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestValidateNodeTypeAcceptsDefinedValues(t *testing.T) {
	for raw, name := range irv1.NodeType_name {
		if name == "NODE_TYPE_UNSPECIFIED" {
			continue
		}
		if err := ValidateNodeType(irv1.NodeType(raw)); err != nil {
			t.Fatalf("ValidateNodeType(%s) should be valid", name)
		}
	}
}

func TestValidateEdgeTypeAcceptsDefinedValues(t *testing.T) {
	for raw, name := range irv1.EdgeType_name {
		if name == "EDGE_TYPE_UNSPECIFIED" {
			continue
		}
		if err := ValidateEdgeType(irv1.EdgeType(raw)); err != nil {
			t.Fatalf("ValidateEdgeType(%s) should be valid", name)
		}
	}
}

func TestValidateNodeTypeRejectsInvalidValues(t *testing.T) {
	if err := ValidateNodeType(irv1.NodeType_NODE_TYPE_UNSPECIFIED); err == nil {
		t.Fatal("ValidateNodeType should reject NODE_TYPE_UNSPECIFIED")
	}
	if err := ValidateNodeType(irv1.NodeType(-1)); err == nil {
		t.Fatal("ValidateNodeType should reject negative value")
	}
	if err := ValidateNodeType(irv1.NodeType(999)); err == nil {
		t.Fatal("ValidateNodeType should reject unknown numeric value")
	}
}

func TestValidateEdgeTypeRejectsInvalidValues(t *testing.T) {
	if err := ValidateEdgeType(irv1.EdgeType_EDGE_TYPE_UNSPECIFIED); err == nil {
		t.Fatal("ValidateEdgeType should reject EDGE_TYPE_UNSPECIFIED")
	}
	if err := ValidateEdgeType(irv1.EdgeType(-1)); err == nil {
		t.Fatal("ValidateEdgeType should reject negative value")
	}
	if err := ValidateEdgeType(irv1.EdgeType(999)); err == nil {
		t.Fatal("ValidateEdgeType should reject unknown numeric value")
	}
}

func TestRelationNameUsesCfgCompatibility(t *testing.T) {
	if got := RelationName(irv1.EdgeType_EDGE_TYPE_CFG_TRUE_BRANCH); got != "CFG_TRUE" {
		t.Fatalf("RelationName(CFG_TRUE_BRANCH)=%s, want CFG_TRUE", got)
	}
	if got := RelationName(irv1.EdgeType_EDGE_TYPE_CFG_FALSE_BRANCH); got != "CFG_FALSE" {
		t.Fatalf("RelationName(CFG_FALSE_BRANCH)=%s, want CFG_FALSE", got)
	}
}
