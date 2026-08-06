package graphtest

import (
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// goodIR 返回一个最小良构 IR：两个函数节点 + 一条 main->helper 的 CALLS 边。
func goodIR() *irv1.AnalysisResult {
	return &irv1.AnalysisResult{
		ProjectId: "p1",
		Language:  "go",
		Nodes: []*irv1.Node{
			{Id: "f.main", Type: irv1.NodeType_NODE_TYPE_FUNCTION, Name: "main", QualifiedName: "pkg.main"},
			{Id: "f.helper", Type: irv1.NodeType_NODE_TYPE_FUNCTION, Name: "helper", QualifiedName: "pkg.helper"},
		},
		Edges: []*irv1.Edge{
			{SourceId: "f.main", TargetId: "f.helper", Type: irv1.EdgeType_EDGE_TYPE_CALLS},
		},
	}
}

func assertHasRule(t *testing.T, vs []Violation, rule string) {
	t.Helper()
	for _, v := range vs {
		if v.Rule == rule {
			return
		}
	}
	t.Fatalf("expected violation rule %q, got %d violations:\n%s", rule, len(vs), FormatViolations(vs))
}

func TestCheckIR_GoodIR_NoViolations(t *testing.T) {
	if vs := CheckIR(goodIR()); len(vs) != 0 {
		t.Fatalf("expected good IR to have no violations, got:\n%s", FormatViolations(vs))
	}
}

func TestCheckIR_NilResult(t *testing.T) {
	assertHasRule(t, CheckIR(nil), "non_nil")
}

func TestCheckIR_DuplicateNodeID(t *testing.T) {
	ar := goodIR()
	ar.Nodes = append(ar.Nodes, &irv1.Node{Id: "f.main", Type: irv1.NodeType_NODE_TYPE_FUNCTION, Name: "dup"})
	assertHasRule(t, CheckIR(ar), "unique_node_id")
}

func TestCheckIR_EmptyNodeID(t *testing.T) {
	ar := goodIR()
	ar.Nodes[0].Id = ""
	assertHasRule(t, CheckIR(ar), "node_id_nonempty")
}

func TestCheckIR_DanglingEdge(t *testing.T) {
	ar := goodIR()
	ar.Edges = append(ar.Edges, &irv1.Edge{SourceId: "f.main", TargetId: "does.not.exist", Type: irv1.EdgeType_EDGE_TYPE_CALLS})
	assertHasRule(t, CheckIR(ar), "no_dangling_edge")
}

func TestCheckIR_UnspecifiedNodeType(t *testing.T) {
	ar := goodIR()
	ar.Nodes[0].Type = irv1.NodeType_NODE_TYPE_UNSPECIFIED
	assertHasRule(t, CheckIR(ar), "valid_node_type")
}

func TestCheckIR_UnspecifiedEdgeType(t *testing.T) {
	ar := goodIR()
	ar.Edges[0].Type = irv1.EdgeType_EDGE_TYPE_UNSPECIFIED
	assertHasRule(t, CheckIR(ar), "valid_edge_type")
}

func TestFacts_HasNodeAndEdge(t *testing.T) {
	ar := goodIR()
	if !HasNode(ar, irv1.NodeType_NODE_TYPE_FUNCTION, "main") {
		t.Error("expected to find FUNCTION node named main")
	}
	if !HasNode(ar, irv1.NodeType_NODE_TYPE_FUNCTION, "pkg.helper") {
		t.Error("expected to find node by qualified name pkg.helper")
	}
	if !HasEdge(ar, "main", irv1.EdgeType_EDGE_TYPE_CALLS, "helper") {
		t.Error("expected main --CALLS--> helper")
	}
	if HasEdge(ar, "helper", irv1.EdgeType_EDGE_TYPE_CALLS, "main") {
		t.Error("did not expect reverse edge helper --CALLS--> main")
	}
}

func TestFacts_Asserts(t *testing.T) {
	ar := goodIR()
	MustHaveNode(t, ar, irv1.NodeType_NODE_TYPE_FUNCTION, "main")
	MustHaveEdge(t, ar, "main", irv1.EdgeType_EDGE_TYPE_CALLS, "helper")
	MustNotHaveEdge(t, ar, "helper", irv1.EdgeType_EDGE_TYPE_CALLS, "main")
}

func TestFacts_Counts(t *testing.T) {
	ar := goodIR()
	if got := CountNodes(ar, irv1.NodeType_NODE_TYPE_FUNCTION); got != 2 {
		t.Errorf("CountNodes(FUNCTION) = %d, want 2", got)
	}
	if got := CountEdges(ar, irv1.EdgeType_EDGE_TYPE_CALLS); got != 1 {
		t.Errorf("CountEdges(CALLS) = %d, want 1", got)
	}
}

func TestCanonicalRelationTypes(t *testing.T) {
	c := CanonicalRelationTypes()
	if _, ok := c["CALLS"]; !ok {
		t.Errorf("expected CALLS in canonical set")
	}
	if !IsCanonicalRelation("CALLS") {
		t.Errorf("IsCanonicalRelation(CALLS) = false, want true")
	}
	if IsCanonicalRelation("EDGE_TYPE_UNSPECIFIED") {
		t.Errorf("UNSPECIFIED must not be canonical")
	}
	if IsCanonicalRelation("TOTALLY_MADE_UP") {
		t.Errorf("made-up relation must not be canonical")
	}
}
