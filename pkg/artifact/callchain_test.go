package artifact

import (
	"strings"
	"testing"
)

func TestBuildCallChainMermaid_Basic(t *testing.T) {
	flow := FlowEvidence{
		Root: "main",
		Edges: []FlowEdgeEvidence{
			{Caller: "main", Callee: "(App).Run"},
			{Caller: "(App).Run", Callee: "loadConfig"},
			{Caller: "main", Callee: "(App).Run"}, // 重复 → 去重
			{Caller: "x", Callee: "x"},            // 自环 → 丢弃
		},
	}
	res, ok := buildCallChainMermaid(flow, defaultMermaidOptions())
	if !ok {
		t.Fatal("expected ok=true")
	}
	if !strings.HasPrefix(res.Block, "```mermaid\nflowchart TD\n") || !strings.HasSuffix(res.Block, "```") {
		t.Fatalf("unexpected block:\n%s", res.Block)
	}
	if res.EdgeCount != 2 {
		t.Fatalf("edge count = %d, want 2 (dedup + drop self-loop)", res.EdgeCount)
	}
	if res.NodeCount != 3 {
		t.Fatalf("node count = %d, want 3 (main, (App).Run, loadConfig)", res.NodeCount)
	}
	for _, lbl := range []string{`["main"]`, `["(App).Run"]`, `["loadConfig"]`} {
		if !strings.Contains(res.Block, lbl) {
			t.Fatalf("missing label %s:\n%s", lbl, res.Block)
		}
	}
}

func TestBuildCallChainMermaid_FailOpenEmpty(t *testing.T) {
	if _, ok := buildCallChainMermaid(FlowEvidence{Root: "x"}, defaultMermaidOptions()); ok {
		t.Fatal("expected ok=false for no edges")
	}
}

func TestBuildCallChainMermaid_EdgeCap(t *testing.T) {
	flow := FlowEvidence{Root: "r"}
	for i := 0; i < 6; i++ {
		flow.Edges = append(flow.Edges, FlowEdgeEvidence{Caller: string(rune('A' + i)), Callee: string(rune('a' + i))})
	}
	res, ok := buildCallChainMermaid(flow, mermaidOptions{MaxNodes: 40, MaxEdges: 2})
	if !ok {
		t.Fatal("expected ok=true")
	}
	if res.EdgeCount != 2 || !res.Truncated {
		t.Fatalf("edge cap not applied: edges=%d truncated=%v", res.EdgeCount, res.Truncated)
	}
}

func TestReadableCallName(t *testing.T) {
	cases := []struct{ qn, name, want string }{
		{"github.com/acme/proto/ir/v1.(AnalysisMetrics).Reset", "Reset", "(AnalysisMetrics).Reset"},
		{"github.com/acme/pkg/analyzer.DoThing", "DoThing", "analyzer.DoThing"},
		{"", "Bare", "Bare"},
		{"sync", "", "sync"},
	}
	for _, c := range cases {
		if got := readableCallName(c.qn, c.name); got != c.want {
			t.Errorf("readableCallName(%q,%q)=%q want %q", c.qn, c.name, got, c.want)
		}
	}
}
