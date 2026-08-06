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

func TestBuildClassDiagramMermaid_Basic(t *testing.T) {
	tr := TypeRelationsEvidence{
		Types: []TypeMemberEvidence{
			{QN: "pkg/a.Analyzer", Name: "Analyzer", Kind: "interface", Methods: []string{"Analyze", "Name"}},
			{QN: "pkg/a.GoAnalyzer", Name: "GoAnalyzer", Kind: "struct", Methods: []string{"Analyze"}},
			{QN: "pkg/a.BaseAnalyzer", Name: "BaseAnalyzer", Kind: "struct", Methods: []string{"reset"}},
		},
		Relations: []TypeRelationEdgeEvidence{
			{From: "pkg/a.GoAnalyzer", To: "pkg/a.Analyzer", Kind: "implements"},
			{From: "pkg/a.GoAnalyzer", To: "pkg/a.BaseAnalyzer", Kind: "embeds"},
			{From: "pkg/a.GoAnalyzer", To: "pkg/a.Analyzer", Kind: "implements"}, // 去重
		},
	}
	res, ok := buildClassDiagramMermaid(tr, defaultMermaidOptions())
	if !ok {
		t.Fatal("expected ok=true")
	}
	if !strings.HasPrefix(res.Block, "```mermaid\nclassDiagram\n") || !strings.HasSuffix(res.Block, "```") {
		t.Fatalf("unexpected block:\n%s", res.Block)
	}
	if !strings.Contains(res.Block, "<<interface>>") {
		t.Errorf("interface annotation missing:\n%s", res.Block)
	}
	if !strings.Contains(res.Block, "..|> ") || !strings.Contains(res.Block, ": implements") {
		t.Errorf("implements relation missing:\n%s", res.Block)
	}
	if !strings.Contains(res.Block, "--|> ") || !strings.Contains(res.Block, ": embeds") {
		t.Errorf("embeds relation missing:\n%s", res.Block)
	}
	if res.NodeCount != 3 {
		t.Errorf("node count = %d, want 3", res.NodeCount)
	}
	if res.EdgeCount != 2 {
		t.Errorf("edge count = %d, want 2 (dedup)", res.EdgeCount)
	}
	// 标签用真实类型名展示。
	if !strings.Contains(res.Block, `["Analyzer"]`) || !strings.Contains(res.Block, `["GoAnalyzer"]`) {
		t.Errorf("display labels missing:\n%s", res.Block)
	}
}

func TestBuildClassDiagramMermaid_EmptyFailOpen(t *testing.T) {
	if _, ok := buildClassDiagramMermaid(TypeRelationsEvidence{}, defaultMermaidOptions()); ok {
		t.Error("empty type relations should fail-open (ok=false)")
	}
}

// 同名异包类型用 QN 身份区分，不合并为一个类（codex review P2 修复回归）。
func TestBuildClassDiagramMermaid_SameNameDistinctByQN(t *testing.T) {
	tr := TypeRelationsEvidence{
		Types: []TypeMemberEvidence{
			{QN: "pkg/analyzer.Analyzer", Name: "Analyzer", Kind: "interface"},
			{QN: "pkg/worker.Analyzer", Name: "Analyzer", Kind: "interface"},
			{QN: "pkg/worker.GoAnalyzer", Name: "GoAnalyzer", Kind: "struct"},
		},
		Relations: []TypeRelationEdgeEvidence{
			{From: "pkg/worker.GoAnalyzer", To: "pkg/worker.Analyzer", Kind: "implements"},
		},
	}
	res, ok := buildClassDiagramMermaid(tr, defaultMermaidOptions())
	if !ok {
		t.Fatal("expected ok=true")
	}
	if res.NodeCount != 3 {
		t.Fatalf("node count = %d, want 3 (两个同名 Analyzer 不合并)", res.NodeCount)
	}
	// 边只连 worker.GoAnalyzer→worker.Analyzer，不误连到 analyzer.Analyzer。
	if res.EdgeCount != 1 {
		t.Fatalf("edge count = %d, want 1", res.EdgeCount)
	}
}

func TestRenderKeyFlowDiagrams_MultiAndCallSites(t *testing.T) {
	flows := []FlowEvidence{
		{Root: "Serve", Edges: []FlowEdgeEvidence{
			{Caller: "Serve", Callee: "route", Position: "pkg/api/server.go:42"},
			{Caller: "route", Callee: "handle", Position: "pkg/api/router.go:88"},
			{Caller: "Serve", Callee: "route", Position: "pkg/api/server.go:42"}, // 去重
		}},
		{Root: "Worker", Edges: []FlowEdgeEvidence{
			{Caller: "Worker", Callee: "run", Position: ""}, // 无 position → 调用点清单跳过
		}},
	}
	block, metas := renderKeyFlowDiagrams(flows, 3)
	if block == "" {
		t.Fatal("expected non-empty multi-flow block")
	}
	if len(metas) != 2 {
		t.Fatalf("metas = %d, want 2 flows", len(metas))
	}
	if !strings.Contains(block, "**流程 1 · `Serve`**") || !strings.Contains(block, "**流程 2 · `Worker`**") {
		t.Errorf("missing per-flow captions:\n%s", block)
	}
	// 流程 1 的调用点带 file:line（去重后 2 条）。
	if !strings.Contains(block, "pkg/api/server.go:42") || !strings.Contains(block, "pkg/api/router.go:88") {
		t.Errorf("missing call-site file:line:\n%s", block)
	}
	if strings.Count(block, "pkg/api/server.go:42") != 1 {
		t.Errorf("call site not deduped:\n%s", block)
	}
}
