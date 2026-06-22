package artifact

import (
	"strings"
	"testing"
)

func sampleEvidence() ProjectEvidence {
	return ProjectEvidence{
		Packages: []PackageEvidence{
			{Path: "github.com/acme/app/api", Name: "api", FileCount: 5},
			{Path: "github.com/acme/app/graph/neo4j", Name: "neo4j"},
			{Path: "github.com/acme/app/store", Name: "store"},
		},
		PackageRelations: []PackageRelationEvidence{
			{Source: "github.com/acme/app/api", Target: "github.com/acme/app/store", Count: 3, Kind: "imports"},
		},
		CrossPackageCalls: []PackageRelationEvidence{
			{Source: "github.com/acme/app/api", Target: "github.com/acme/app/graph/neo4j", Count: 42, Kind: "calls"},
		},
	}
}

func TestBuildPackageGraphMermaid_Basic(t *testing.T) {
	res, ok := buildPackageGraphMermaid(sampleEvidence(), defaultMermaidOptions())
	if !ok {
		t.Fatal("expected ok=true for evidence with edges")
	}
	if !strings.HasPrefix(res.Block, "```mermaid\nflowchart LR\n") {
		t.Fatalf("unexpected block prefix:\n%s", res.Block)
	}
	if !strings.HasSuffix(res.Block, "```") {
		t.Fatalf("block must end with fence:\n%s", res.Block)
	}
	if res.NodeCount != 3 || res.EdgeCount != 2 {
		t.Fatalf("node/edge count = %d/%d, want 3/2", res.NodeCount, res.EdgeCount)
	}
	// 高 count 的跨包调用边应排在前（calls 42 > imports 3）。
	idxCalls := strings.Index(res.Block, "calls 42")
	idxImports := strings.Index(res.Block, "imports 3")
	if idxCalls < 0 || idxImports < 0 || idxCalls > idxImports {
		t.Fatalf("edges not sorted by count desc:\n%s", res.Block)
	}
	// 标签用短名，节点 ID 消毒为 pN（不含路径分隔符）。
	if !strings.Contains(res.Block, `["neo4j"]`) {
		t.Fatalf("expected short label neo4j:\n%s", res.Block)
	}
	if strings.Contains(res.Block, "github.com/acme") {
		t.Fatalf("raw package path must not appear as node id:\n%s", res.Block)
	}
}

func TestBuildPackageGraphMermaid_Deterministic(t *testing.T) {
	a, _ := buildPackageGraphMermaid(sampleEvidence(), defaultMermaidOptions())
	b, _ := buildPackageGraphMermaid(sampleEvidence(), defaultMermaidOptions())
	if a.Block != b.Block {
		t.Fatalf("non-deterministic output:\n--- A ---\n%s\n--- B ---\n%s", a.Block, b.Block)
	}
}

func TestBuildPackageGraphMermaid_FailOpenNoEdges(t *testing.T) {
	e := ProjectEvidence{Packages: []PackageEvidence{{Path: "a", Name: "a"}, {Path: "b", Name: "b"}}}
	if _, ok := buildPackageGraphMermaid(e, defaultMermaidOptions()); ok {
		t.Fatal("expected ok=false when there are no edges (fail-open skip)")
	}
}

func TestBuildPackageGraphMermaid_FailOpenEmpty(t *testing.T) {
	if _, ok := buildPackageGraphMermaid(ProjectEvidence{}, defaultMermaidOptions()); ok {
		t.Fatal("expected ok=false for empty evidence")
	}
}

func TestBuildPackageGraphMermaid_DedupAndSelfLoop(t *testing.T) {
	e := ProjectEvidence{
		Packages: []PackageEvidence{{Path: "a", Name: "a"}, {Path: "b", Name: "b"}},
		PackageRelations: []PackageRelationEvidence{
			{Source: "a", Target: "b", Count: 1, Kind: "imports"},
			{Source: "a", Target: "b", Count: 2, Kind: "imports"}, // 重复 → 合并 count=3
			{Source: "a", Target: "a", Count: 9, Kind: "imports"}, // 自环 → 丢弃
		},
	}
	res, ok := buildPackageGraphMermaid(e, defaultMermaidOptions())
	if !ok {
		t.Fatal("expected ok=true")
	}
	if res.EdgeCount != 1 {
		t.Fatalf("edge count = %d, want 1 (dedup + drop self-loop)", res.EdgeCount)
	}
	if !strings.Contains(res.Block, "imports 3") {
		t.Fatalf("duplicate edges should aggregate count to 3:\n%s", res.Block)
	}
}

func TestBuildPackageGraphMermaid_EdgeCap(t *testing.T) {
	e := ProjectEvidence{}
	// 构造 5 条独立边，cap=2。
	for i := 0; i < 6; i++ {
		src := string(rune('A' + i))
		dst := string(rune('a' + i))
		e.Packages = append(e.Packages, PackageEvidence{Path: src, Name: src}, PackageEvidence{Path: dst, Name: dst})
		e.PackageRelations = append(e.PackageRelations, PackageRelationEvidence{Source: src, Target: dst, Count: i + 1, Kind: "imports"})
	}
	res, ok := buildPackageGraphMermaid(e, mermaidOptions{MaxNodes: 40, MaxEdges: 2})
	if !ok {
		t.Fatal("expected ok=true")
	}
	if res.EdgeCount != 2 {
		t.Fatalf("edge count = %d, want 2 (capped)", res.EdgeCount)
	}
	if !res.Truncated {
		t.Fatal("expected Truncated=true when edges exceed cap")
	}
}

func TestInjectArchitectureDiagram_AfterH1(t *testing.T) {
	content := "# 项目画像\n\n这是正文第一段。\n\n## 主要模块\n内容"
	block := "```mermaid\nflowchart LR\n    p0[\"api\"]\n```"
	out := injectArchitectureDiagram(content, block)

	if !strings.HasPrefix(out, "# 项目画像\n\n"+architectureDiagramSection) {
		t.Fatalf("diagram section must follow H1:\n%s", out)
	}
	if !strings.Contains(out, block) {
		t.Fatalf("mermaid block missing:\n%s", out)
	}
	if !strings.Contains(out, "这是正文第一段。") || !strings.Contains(out, "## 主要模块") {
		t.Fatalf("original body must be preserved:\n%s", out)
	}
	// H1 在最前，图谱章节在正文之前。
	if strings.Index(out, architectureDiagramSection) > strings.Index(out, "这是正文第一段。") {
		t.Fatalf("diagram should precede body:\n%s", out)
	}
}

func TestInjectArchitectureDiagram_Idempotent(t *testing.T) {
	content := "# T\n\nbody"
	block := "```mermaid\nflowchart LR\n    p0[\"a\"]\n```"
	once := injectArchitectureDiagram(content, block)
	twice := injectArchitectureDiagram(once, block)
	if once != twice {
		t.Fatalf("injection must be idempotent:\n--- once ---\n%s\n--- twice ---\n%s", once, twice)
	}
}

func TestInjectArchitectureDiagram_NoH1(t *testing.T) {
	content := "没有标题的正文"
	block := "```mermaid\nflowchart LR\n    p0[\"a\"]\n```"
	out := injectArchitectureDiagram(content, block)
	if !strings.HasPrefix(out, architectureDiagramSection) {
		t.Fatalf("without H1 the section should be prepended:\n%s", out)
	}
	if !strings.Contains(out, "没有标题的正文") {
		t.Fatalf("original content preserved:\n%s", out)
	}
}
