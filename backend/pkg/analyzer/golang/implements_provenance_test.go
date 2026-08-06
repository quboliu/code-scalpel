package golang

import (
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// TestAppendImplementsToIR_ProvenanceTagged 验证 W6 P1.2 改造：
// 合成的 IMPLEMENTS 边必须带 provenance="heuristic_go_interface_implements"。
//
// 来源：v1.1 sprint W6，按 ADR-0001 §2.5 + ADR-0004 provenance_required 全局约束。
func TestAppendImplementsToIR_ProvenanceTagged(t *testing.T) {
	ir := &irv1.AnalysisResult{
		Nodes: []*irv1.Node{
			{Id: "struct:MyType"},
			{Id: "iface:Reader"},
			{Id: "iface:Writer"},
		},
		Metrics: &irv1.AnalysisMetrics{
			EdgesByType: make(map[string]int64),
		},
	}

	edges := []ImplementsEdge{
		{TypeID: "struct:MyType", InterfaceID: "iface:Reader", ViaPointer: false},
		{TypeID: "struct:MyType", InterfaceID: "iface:Writer", ViaPointer: true},
	}

	appendImplementsToIR(ir, edges)

	if len(ir.Edges) != 2 {
		t.Fatalf("expected 2 IMPLEMENTS edges, got %d", len(ir.Edges))
	}

	for i, edge := range ir.Edges {
		if edge.Type != irv1.EdgeType_EDGE_TYPE_IMPLEMENTS {
			t.Errorf("edge %d: wrong type %v", i, edge.Type)
		}
		prov, ok := edge.Properties["provenance"]
		if !ok {
			t.Errorf("edge %d: missing provenance property", i)
			continue
		}
		if prov != "heuristic_go_interface_implements" {
			t.Errorf("edge %d: expected provenance=heuristic_go_interface_implements, got %q", i, prov)
		}
	}

	// 第二条边 ViaPointer=true 应也保留 via_pointer 字段
	if ir.Edges[1].Properties["via_pointer"] != "true" {
		t.Errorf("edge 1: expected via_pointer=true, got %q", ir.Edges[1].Properties["via_pointer"])
	}
}

// TestAppendImplementsToIR_EmptyEdges 验证空输入不 panic。
func TestAppendImplementsToIR_EmptyEdges(t *testing.T) {
	ir := &irv1.AnalysisResult{Metrics: &irv1.AnalysisMetrics{}}
	appendImplementsToIR(ir, nil)
	if len(ir.Edges) != 0 {
		t.Errorf("expected 0 edges, got %d", len(ir.Edges))
	}
}

// TestAppendImplementsToIR_SkipMissingNodes 验证 source/target 节点不在 IR 时 skip。
func TestAppendImplementsToIR_SkipMissingNodes(t *testing.T) {
	ir := &irv1.AnalysisResult{
		Nodes: []*irv1.Node{
			{Id: "struct:Existing"},
		},
		Metrics: &irv1.AnalysisMetrics{EdgesByType: make(map[string]int64)},
	}
	edges := []ImplementsEdge{
		{TypeID: "struct:Existing", InterfaceID: "iface:Missing"}, // target 不存在 → skip
		{TypeID: "struct:Missing", InterfaceID: "iface:Other"},    // source 不存在 → skip
	}
	appendImplementsToIR(ir, edges)
	if len(ir.Edges) != 0 {
		t.Errorf("expected 0 edges (all skipped), got %d", len(ir.Edges))
	}
}
