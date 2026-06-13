package layout

import (
	"context"
	"fmt"
	"reflect"
	"testing"
)

func TestComputeDeterministic(t *testing.T) {
	g := syntheticGraph(200, 600)
	var first *Result
	for i := 0; i < 8; i++ {
		got, err := Compute(context.Background(), g, gridLayouter{}, Options{})
		if err != nil {
			t.Fatalf("Compute run %d: %v", i, err)
		}
		if i == 0 {
			first = got
			continue
		}
		if !reflect.DeepEqual(first.Nodes, got.Nodes) {
			t.Fatalf("nodes differ on run %d", i)
		}
		if !reflect.DeepEqual(first.Communities, got.Communities) {
			t.Fatalf("communities differ on run %d", i)
		}
		if !reflect.DeepEqual(first.Aggregates, got.Aggregates) {
			t.Fatalf("aggregates differ on run %d", i)
		}
	}
}

func TestLouvainTieBreaksByLexicalNodeID(t *testing.T) {
	got := DetectCommunities(
		[]string{"pkg/a", "pkg/b", "pkg/c"},
		[]WeightedEdge{
			{Source: "pkg/a", Target: "pkg/b", Weight: 1},
			{Source: "pkg/a", Target: "pkg/c", Weight: 1},
		},
		LouvainOptions{MaxPasses: 1},
	)
	if got.Assignment["pkg/a"] != got.Assignment["pkg/b"] {
		t.Fatalf("pkg/a joined %q, want pkg/b community %q", got.Assignment["pkg/a"], got.Assignment["pkg/b"])
	}
}

func TestSemanticClass(t *testing.T) {
	cases := map[string]string{
		"CONTAINS":       "structure",
		"CALLS":          "call",
		"IMPLEMENTS":     "type",
		"READS":          "data_flow",
		"CFG_TRUE":       "control_flow",
		"unknown_custom": "other",
	}
	for in, want := range cases {
		if got := SemanticClass(in); got != want {
			t.Fatalf("SemanticClass(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestComputeIncrementalPreservesUnaffectedCommunityCoordinates(t *testing.T) {
	previous := &Result{
		Nodes: map[string]PositionedNode{
			"a": {ID: "a", X: 10, Y: 20, CommunityID: "c0000", FileID: "a.go", PackageID: "pkg/a"},
			"b": {ID: "b", X: 30, Y: 40, CommunityID: "c0000", FileID: "a.go", PackageID: "pkg/a"},
			"c": {ID: "c", X: 500, Y: 600, CommunityID: "c0001", FileID: "c.go", PackageID: "pkg/c"},
		},
		Communities: []Community{
			{ID: "c0000", AnchorX: 0, AnchorY: 0, PackageIDs: []string{"pkg/a"}, NodeCount: 2},
			{ID: "c0001", AnchorX: 400, AnchorY: 500, PackageIDs: []string{"pkg/c"}, NodeCount: 1},
		},
	}
	graph := Graph{
		Nodes: []Node{
			{ID: "a", Kind: KindFunction, PackageID: "pkg/a", FileID: "a.go"},
			{ID: "b", Kind: KindFunction, PackageID: "pkg/a", FileID: "a.go"},
			{ID: "c", Kind: KindFunction, PackageID: "pkg/c", FileID: "c.go"},
			{ID: "d", Kind: KindFunction, PackageID: "pkg/a", FileID: "a.go"},
		},
		Edges: []Edge{{SourceID: "a", TargetID: "b", Kind: "CALLS"}, {SourceID: "c", TargetID: "a", Kind: "CALLS"}},
	}
	result, err := ComputeIncremental(context.Background(), graph, gridLayouter{}, previous, IncrementalChangeSet{AddedNodeIDs: []string{"d"}}, Options{})
	if err != nil {
		t.Fatalf("ComputeIncremental() error = %v", err)
	}
	if result.FullRecompute {
		t.Fatal("ComputeIncremental() full recompute = true, want local recompute")
	}
	got := result.Nodes["c"]
	want := previous.Nodes["c"]
	if got.X != want.X || got.Y != want.Y {
		t.Fatalf("unaffected community coordinate changed: got (%v,%v), want (%v,%v)", got.X, got.Y, want.X, want.Y)
	}
}

// 包结构增量在 D9 重定义为「局部档」（只重排受影响社区），不再升为全图重排；
// 全图重排改由社区映射重合度 < 阈值触发（见 TestRelayoutTierFullRedrawOnLowOverlap）。
func TestComputeIncrementalStructuralPackageThresholdDrivesLocalTier(t *testing.T) {
	previous := &Result{
		Nodes: map[string]PositionedNode{
			"a": {ID: "a", X: 10, Y: 20, CommunityID: "c0000", FileID: "a.go", PackageID: "pkg/a"},
		},
		Communities: []Community{
			{ID: "c0000", AnchorX: 0, AnchorY: 0, PackageIDs: []string{"pkg/a"}, NodeCount: 1},
		},
	}
	graph := Graph{
		Nodes: []Node{
			{ID: "a", Kind: KindFunction, PackageID: "pkg/a", FileID: "a.go"},
			{ID: "b", Kind: KindFunction, PackageID: "pkg/b", FileID: "b.go"},
			{ID: "c", Kind: KindFunction, PackageID: "pkg/c", FileID: "c.go"},
		},
		Edges: []Edge{
			{SourceID: "a", TargetID: "b", Kind: "CALLS"},
			{SourceID: "b", TargetID: "c", Kind: "CALLS"},
		},
	}
	changes := IncrementalChangeSet{AddedNodeIDs: []string{"b", "c"}}

	lowThreshold, err := ComputeIncremental(context.Background(), graph, gridLayouter{}, previous, changes, Options{StructuralPackageThreshold: 1})
	if err != nil {
		t.Fatalf("ComputeIncremental(low threshold) error = %v", err)
	}
	if lowThreshold.FullRecompute {
		t.Fatal("包结构增量不应触发全图重排（D9 局部档）")
	}
	if lowThreshold.Decision.Tier != TierAffectedCommunity {
		t.Fatalf("低阈值档位 = %v, want TierAffectedCommunity", lowThreshold.Decision.Tier)
	}

	defaultThreshold, err := ComputeIncremental(context.Background(), graph, gridLayouter{}, previous, changes, Options{StructuralPackageThreshold: 8})
	if err != nil {
		t.Fatalf("ComputeIncremental(default threshold) error = %v", err)
	}
	if defaultThreshold.FullRecompute {
		t.Fatal("ComputeIncremental(default threshold) full recompute = true, want local recompute")
	}
}

// D9：diff 为空 → 零动作，返回 previous 原物、Tier=None。
func TestRelayoutTierNoneOnEmptyDiff(t *testing.T) {
	previous := &Result{
		Nodes:       map[string]PositionedNode{"a": {ID: "a", X: 1, Y: 2, CommunityID: "c0000", PackageID: "pkg/a"}},
		Communities: []Community{{ID: "c0000", PackageIDs: []string{"pkg/a"}, NodeCount: 1}},
	}
	graph := Graph{Nodes: []Node{{ID: "a", Kind: KindFunction, PackageID: "pkg/a", FileID: "a.go"}}}
	res, err := ComputeIncremental(context.Background(), graph, gridLayouter{}, previous, IncrementalChangeSet{}, Options{})
	if err != nil {
		t.Fatalf("ComputeIncremental error = %v", err)
	}
	if res.Decision.Tier != TierNone {
		t.Fatalf("空 diff 档位 = %v, want TierNone", res.Decision.Tier)
	}
	if res.Result != previous {
		t.Fatal("空 diff 应原样返回 previous，不得重算")
	}
}

// D9：社区映射重合度 < 阈值 → 全图重排 + 重绘事件标记。
func TestRelayoutTierFullRedrawOnLowOverlap(t *testing.T) {
	previous := []Community{
		{ID: "c0000", PackageIDs: []string{"pkg/a", "pkg/b", "pkg/c", "pkg/d"}},
		{ID: "c0001", PackageIDs: []string{"pkg/e", "pkg/f"}},
	}
	current := []Community{
		{ID: "c0000", PackageIDs: []string{"pkg/a"}},
		{ID: "c0001", PackageIDs: []string{"pkg/x", "pkg/y", "pkg/z"}},
	}
	overlap := communityMappingOverlap(previous, current)
	if overlap >= 0.7 {
		t.Fatalf("构造的重合度 = %v, 期望 < 0.7", overlap)
	}
	decision := DecideRelayout(
		IncrementalChangeSet{AddedNodeIDs: []string{"n1"}},
		&Result{Nodes: map[string]PositionedNode{"x": {}}, Communities: previous},
		&Result{Communities: current},
		Options{},
	)
	if decision.Tier != TierFullRedraw || !decision.RedrawEvent {
		t.Fatalf("低重合度判定 = %+v, want TierFullRedraw + RedrawEvent", decision)
	}
}

func BenchmarkComputeSynthetic1e3(b *testing.B) { benchmarkSynthetic(b, 1_000, 3_000) }
func BenchmarkComputeSynthetic1e4(b *testing.B) { benchmarkSynthetic(b, 10_000, 30_000) }
func BenchmarkComputeSynthetic1e5(b *testing.B) { benchmarkSynthetic(b, 100_000, 300_000) }
func BenchmarkLouvainSynthetic1e3(b *testing.B) { benchmarkLouvain(b, 1_000, 3_000) }
func BenchmarkLouvainSynthetic1e4(b *testing.B) { benchmarkLouvain(b, 10_000, 30_000) }
func BenchmarkLouvainSynthetic1e5(b *testing.B) { benchmarkLouvain(b, 100_000, 300_000) }

func benchmarkSynthetic(b *testing.B, nodes, edges int) {
	g := syntheticGraph(nodes, edges)
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := Compute(context.Background(), g, gridLayouter{}, Options{}); err != nil {
			b.Fatal(err)
		}
	}
}

func benchmarkLouvain(b *testing.B, nodes, edges int) {
	ids := make([]string, nodes)
	for i := range ids {
		ids[i] = fmt.Sprintf("pkg/%06d", i)
	}
	es := make([]WeightedEdge, 0, edges)
	for i := 0; i < edges; i++ {
		a := i % nodes
		bb := (i*17 + 23) % nodes
		if a == bb {
			bb = (bb + 1) % nodes
		}
		es = append(es, WeightedEdge{Source: ids[a], Target: ids[bb], Weight: 1})
	}
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_ = DetectCommunities(ids, es, LouvainOptions{})
	}
}

func syntheticGraph(nodeCount, edgeCount int) Graph {
	nodes := make([]Node, 0, nodeCount)
	pkgCount := max(1, nodeCount/200)
	fileCount := max(1, nodeCount/20)
	for i := 0; i < pkgCount && len(nodes) < nodeCount; i++ {
		id := fmt.Sprintf("pkg/%04d", i)
		nodes = append(nodes, Node{ID: id, Kind: KindPackage, Name: id, QualifiedName: id, PackageID: id})
	}
	for i := 0; i < fileCount && len(nodes) < nodeCount; i++ {
		pkg := fmt.Sprintf("pkg/%04d", i%pkgCount)
		file := fmt.Sprintf("%s/file_%05d.go", pkg, i)
		nodes = append(nodes, Node{ID: "file:" + file, Kind: KindFile, Name: file, PackageID: pkg, FileID: file, FilePath: file})
	}
	for i := len(nodes); i < nodeCount; i++ {
		fileIdx := i % fileCount
		pkg := fmt.Sprintf("pkg/%04d", fileIdx%pkgCount)
		file := fmt.Sprintf("%s/file_%05d.go", pkg, fileIdx)
		nodes = append(nodes, Node{
			ID:            fmt.Sprintf("fn:%06d", i),
			Kind:          KindFunction,
			Name:          fmt.Sprintf("fn_%06d", i),
			QualifiedName: fmt.Sprintf("%s.fn_%06d", pkg, i),
			PackageID:     pkg,
			FileID:        file,
			FilePath:      file,
		})
	}
	edges := make([]Edge, 0, edgeCount)
	for i := 0; i < edgeCount; i++ {
		src := nodes[i%len(nodes)].ID
		dst := nodes[(i*31+7)%len(nodes)].ID
		kind := "CALLS"
		if i%5 == 0 {
			kind = "CONTAINS"
		}
		edges = append(edges, Edge{SourceID: src, TargetID: dst, Kind: kind, Weight: 1})
	}
	return Graph{Nodes: nodes, Edges: edges}
}
