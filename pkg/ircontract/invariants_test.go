package ircontract

import (
	"strings"
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

const (
	baselineAliasID        = "type-alias:UserID"
	baselineTargetID       = "named-type:UserID"
	baselineSecondTargetID = "named-type:AccountID"
	baselineFunctionID     = "function:lookup"
	baselineMethodID       = "method:Repo.Lookup"
)

func TestCheckIRInvariants_WellFormedBaseline(t *testing.T) {
	assertNoViolations(t, wellFormedAnalysisResult())
}

func TestCheckIRInvariants_NonNil(t *testing.T) {
	t.Run("nil analysis result", func(t *testing.T) {
		vs := CheckIRInvariants(nil)
		if len(vs) != 1 {
			t.Fatalf("CheckIRInvariants(nil) returned %d violations, want 1: %v", len(vs), vs)
		}
		assertHasRule(t, vs, "non_nil")
	})

	t.Run("nil node", func(t *testing.T) {
		ar := wellFormedAnalysisResult()
		ar.Nodes[3] = nil

		vs := CheckIRInvariants(ar)
		if len(vs) != 1 {
			t.Fatalf("CheckIRInvariants returned %d violations, want 1:\n%s", len(vs), FormatViolations(vs))
		}
		assertHasRule(t, vs, "non_nil")
	})

	t.Run("nil edge", func(t *testing.T) {
		ar := wellFormedAnalysisResult()
		ar.Edges[0] = nil

		vs := CheckIRInvariants(ar)
		if len(vs) != 1 {
			t.Fatalf("CheckIRInvariants returned %d violations, want 1:\n%s", len(vs), FormatViolations(vs))
		}
		assertHasRule(t, vs, "non_nil")
	})
}

func TestCheckIRInvariants_NodeIDNonempty(t *testing.T) {
	ar := wellFormedAnalysisResult()
	ar.Nodes[3].Id = ""

	vs := CheckIRInvariants(ar)
	assertHasRule(t, vs, "node_id_nonempty")
}

func TestCheckIRInvariants_ValidNodeType(t *testing.T) {
	ar := wellFormedAnalysisResult()
	ar.Nodes[3].Type = irv1.NodeType_NODE_TYPE_UNSPECIFIED

	vs := CheckIRInvariants(ar)
	assertHasRule(t, vs, "valid_node_type")
}

func TestCheckIRInvariants_UniqueNodeID(t *testing.T) {
	ar := wellFormedAnalysisResult()
	ar.Nodes[3].Id = baselineMethodID

	vs := CheckIRInvariants(ar)
	assertHasRule(t, vs, "unique_node_id")
}

func TestCheckIRInvariants_ValidEdgeType(t *testing.T) {
	ar := wellFormedAnalysisResult()
	ar.Edges[0].Type = irv1.EdgeType_EDGE_TYPE_UNSPECIFIED

	vs := CheckIRInvariants(ar)
	assertHasRule(t, vs, "valid_edge_type")
}

func TestCheckIRInvariants_NoDanglingEdge(t *testing.T) {
	t.Run("source", func(t *testing.T) {
		ar := wellFormedAnalysisResult()
		ar.Edges[0].SourceId = "missing-source"

		vs := CheckIRInvariants(ar)
		assertHasRule(t, vs, "no_dangling_edge")
	})

	t.Run("target", func(t *testing.T) {
		ar := wellFormedAnalysisResult()
		ar.Edges[0].TargetId = "missing-target"

		vs := CheckIRInvariants(ar)
		assertHasRule(t, vs, "no_dangling_edge")
	})
}

func TestCheckIRInvariants_EdgeVocab(t *testing.T) {
	ar := wellFormedAnalysisResult()
	ar.Nodes[0].Type = irv1.NodeType_NODE_TYPE_PACKAGE

	vs := CheckIRInvariants(ar)
	assertHasRule(t, vs, "edge_vocab")
}

func TestCheckIRInvariants_OutDegree(t *testing.T) {
	ar := wellFormedAnalysisResult()
	ar.Edges = append(ar.Edges, edge(
		baselineAliasID,
		baselineSecondTargetID,
		irv1.EdgeType_EDGE_TYPE_ALIASES,
	))

	vs := CheckIRInvariants(ar)
	assertHasRule(t, vs, "out_degree")
}

func TestDuplicateNodeIDs(t *testing.T) {
	if got := DuplicateNodeIDs(wellFormedAnalysisResult()); len(got) != 0 {
		t.Fatalf("DuplicateNodeIDs on well formed graph = %v, want empty", got)
	}

	ar := wellFormedAnalysisResult()
	ar.Nodes[3].Id = baselineMethodID

	got := DuplicateNodeIDs(ar)
	if len(got) != 1 || got[0] != baselineMethodID {
		t.Fatalf("DuplicateNodeIDs = %v, want [%s]", got, baselineMethodID)
	}
}

func TestFormatViolations(t *testing.T) {
	got := FormatViolations([]Violation{
		{Rule: "valid_edge_type", Detail: "edge has unspecified type"},
		{Rule: "node_id_nonempty", Detail: "node has empty id"},
	})
	if got == "" {
		t.Fatal("FormatViolations returned empty string for non-empty violations")
	}
	for _, rule := range []string{"valid_edge_type", "node_id_nonempty"} {
		if !strings.Contains(got, rule) {
			t.Fatalf("FormatViolations() = %q, want it to contain rule %q", got, rule)
		}
	}
}

func wellFormedAnalysisResult() *irv1.AnalysisResult {
	return &irv1.AnalysisResult{
		ProjectId: "ircontract-invariant-test",
		Language:  "go",
		Nodes: []*irv1.Node{
			node(baselineAliasID, irv1.NodeType_NODE_TYPE_TYPE_ALIAS),
			node(baselineTargetID, irv1.NodeType_NODE_TYPE_NAMED_TYPE),
			node(baselineSecondTargetID, irv1.NodeType_NODE_TYPE_NAMED_TYPE),
			node(baselineFunctionID, irv1.NodeType_NODE_TYPE_FUNCTION),
			node(baselineMethodID, irv1.NodeType_NODE_TYPE_METHOD),
		},
		Edges: []*irv1.Edge{
			edge(baselineAliasID, baselineTargetID, irv1.EdgeType_EDGE_TYPE_ALIASES),
		},
	}
}

func node(id string, nodeType irv1.NodeType) *irv1.Node {
	return &irv1.Node{
		Id:   id,
		Type: nodeType,
		Name: id,
	}
}

func edge(sourceID, targetID string, edgeType irv1.EdgeType) *irv1.Edge {
	return &irv1.Edge{
		SourceId: sourceID,
		TargetId: targetID,
		Type:     edgeType,
	}
}

func assertNoViolations(t *testing.T, ar *irv1.AnalysisResult) {
	t.Helper()
	if vs := CheckIRInvariants(ar); len(vs) != 0 {
		t.Fatalf("CheckIRInvariants returned violations for well formed graph:\n%s", FormatViolations(vs))
	}
}

func assertHasRule(t *testing.T, vs []Violation, rule string) {
	t.Helper()
	if !hasRule(vs, rule) {
		t.Fatalf("expected violation rule %q, got:\n%s", rule, FormatViolations(vs))
	}
}

func hasRule(vs []Violation, rule string) bool {
	for _, v := range vs {
		if v.Rule == rule {
			return true
		}
	}
	return false
}
