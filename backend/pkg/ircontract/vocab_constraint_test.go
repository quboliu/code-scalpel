package ircontract

import (
	"strings"
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestValidateEdgeWithEndpoints_AllEdgesWithValidEndpointsPass(t *testing.T) {
	if len(edgeConstraints) != 33 {
		t.Fatalf("expect 33 edges in vocabulary, got %d", len(edgeConstraints))
	}

	for edgeType, constraint := range edgeConstraints {
		if len(constraint.Sources) == 0 || len(constraint.Targets) == 0 {
			t.Fatalf("edge %s has incomplete endpoints", RelationName(edgeType))
		}
		if err := ValidateEdgeWithEndpoints(edgeType, constraint.Sources[0], constraint.Targets[0]); err != nil {
			t.Fatalf("ValidateEdgeWithEndpoints(%s) should pass: %v", RelationName(edgeType), err)
		}
	}
}

func TestValidateBatchOutDegree_RejectsToOneEdges(t *testing.T) {
	for edgeType, constraint := range edgeConstraints {
		if !strings.HasSuffix(constraint.Cardinality, "-to-one") {
			continue
		}
		err := ValidateBatchOutDegree([]*irv1.Edge{
			{Type: edgeType, SourceId: "same_source", TargetId: "target1"},
			{Type: edgeType, SourceId: "same_source", TargetId: "target2"},
		})
		if err == nil {
			t.Fatalf("source out-degree strict-one not enforced for %s", RelationName(edgeType))
		}
	}
}

func TestValidateBatchOutDegree_RejectsStrongEdgeSelfLoop(t *testing.T) {
	found := false
	for edgeType, constraint := range edgeConstraints {
		if !constraint.StrongEdge {
			continue
		}
		found = true
		if err := ValidateBatchOutDegree([]*irv1.Edge{
			{Type: edgeType, SourceId: "node-id", TargetId: "node-id"},
		}); err == nil {
			t.Fatalf("self-loop should be rejected for strong edge %s", RelationName(edgeType))
		}
		break
	}
	if !found {
		t.Fatal("no strong edge found in constraints")
	}
}

// TestValidateBatchOutDegree_AllowsCFGSelfLoop 是 ADR-0004 v1.1.1 修订的回归测试：
// CFG_NEXT / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH 自环必须放行（loop back-edges
// 在单 basic-block 死循环里的合法表示，prometheus v3.11.3 实测触发）。
func TestValidateBatchOutDegree_AllowsCFGSelfLoop(t *testing.T) {
	cfgEdges := []irv1.EdgeType{
		irv1.EdgeType_EDGE_TYPE_CFG_NEXT,
		irv1.EdgeType_EDGE_TYPE_CFG_TRUE_BRANCH,
		irv1.EdgeType_EDGE_TYPE_CFG_FALSE_BRANCH,
	}
	for _, edgeType := range cfgEdges {
		err := ValidateBatchOutDegree([]*irv1.Edge{
			{Type: edgeType, SourceId: "bb:fn:0", TargetId: "bb:fn:0"},
		})
		if err != nil {
			t.Fatalf("CFG self-loop must be allowed for %s, got: %v", RelationName(edgeType), err)
		}
	}
}

// TestValidateEdgeWithEndpoints_AcceptsOverrides 是 ADR-0004 v1.1.3 修订的回归测试：
// OVERRIDES（METHOD → METHOD）是 v1.1.3 新增的成员级方法覆盖关系。
func TestValidateEdgeWithEndpoints_AcceptsOverrides(t *testing.T) {
	if err := ValidateEdgeWithEndpoints(
		irv1.EdgeType_EDGE_TYPE_OVERRIDES,
		irv1.NodeType_NODE_TYPE_METHOD,
		irv1.NodeType_NODE_TYPE_METHOD,
	); err != nil {
		t.Fatalf("OVERRIDES METHOD→METHOD must pass, got: %v", err)
	}
}

func TestValidateEdgeWithEndpoints_RejectsAliasesWrongSource(t *testing.T) {
	constraint, ok := edgeConstraints[irv1.EdgeType_EDGE_TYPE_ALIASES]
	if !ok {
		t.Fatal("ALIASES constraint missing")
	}
	if len(constraint.Targets) == 0 {
		t.Fatal("ALIASES constraint should have targets")
	}

	err := ValidateEdgeWithEndpoints(irv1.EdgeType_EDGE_TYPE_ALIASES, irv1.NodeType_NODE_TYPE_PACKAGE, constraint.Targets[0])
	if err == nil {
		t.Fatal("ALIASES with wrong source NodeType should be rejected")
	}
}
