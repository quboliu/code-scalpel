package neo4j

import "testing"

func TestRankKeyFlows(t *testing.T) {
	// star：root 直接调用多个 leaf（边全为 depth 0）。
	star := KeyFlowData{RootName: "Star", Edges: []FlowEdgeData{
		{CallerName: "Star", CalleeName: "a", Depth: 0},
		{CallerName: "Star", CalleeName: "b", Depth: 0},
		{CallerName: "Star", CalleeName: "c", Depth: 0},
	}}
	// deep：真多层链路（含 depth 1/2）。
	deep := KeyFlowData{RootName: "Deep", Edges: []FlowEdgeData{
		{CallerName: "Deep", CalleeName: "x", Depth: 0},
		{CallerName: "x", CalleeName: "y", Depth: 1},
		{CallerName: "y", CalleeName: "z", Depth: 2},
	}}
	// shallowDeep：仅 2 hop（含 depth 1），边更少。
	shallowDeep := KeyFlowData{RootName: "Shallow", Edges: []FlowEdgeData{
		{CallerName: "Shallow", CalleeName: "m", Depth: 0},
		{CallerName: "m", CalleeName: "n", Depth: 1},
	}}

	got := rankKeyFlows([]KeyFlowData{star, shallowDeep, deep}, 2)
	if len(got) != 2 {
		t.Fatalf("want 2 flows, got %d", len(got))
	}
	// 真多层优先：deep（maxDepth 2）> shallowDeep（maxDepth 1）> star（maxDepth 0）
	if got[0].RootName != "Deep" {
		t.Errorf("rank[0] = %q, want Deep (深链优先)", got[0].RootName)
	}
	if got[1].RootName != "Shallow" {
		t.Errorf("rank[1] = %q, want Shallow (多层优先于星形)", got[1].RootName)
	}
}

func TestRankKeyFlowsDeterministicTiebreak(t *testing.T) {
	// 同深度同边数 → 按 RootName 字典序确定性排序。
	mk := func(root string) KeyFlowData {
		return KeyFlowData{RootName: root, Edges: []FlowEdgeData{
			{CallerName: root, CalleeName: "p", Depth: 0},
			{CallerName: "p", CalleeName: "q", Depth: 1},
		}}
	}
	got := rankKeyFlows([]KeyFlowData{mk("Charlie"), mk("Alpha"), mk("Bravo")}, 3)
	want := []string{"Alpha", "Bravo", "Charlie"}
	for i, w := range want {
		if got[i].RootName != w {
			t.Errorf("rank[%d] = %q, want %q", i, got[i].RootName, w)
		}
	}
}

func TestRankKeyFlowsCapAndEmpty(t *testing.T) {
	if got := rankKeyFlows(nil, 3); len(got) != 0 {
		t.Errorf("nil input → want empty, got %d", len(got))
	}
	one := KeyFlowData{RootName: "Solo", Edges: []FlowEdgeData{{CallerName: "Solo", CalleeName: "x", Depth: 0}}}
	if got := rankKeyFlows([]KeyFlowData{one}, 5); len(got) != 1 {
		t.Errorf("numFlows>len → want clamp to 1, got %d", len(got))
	}
}
