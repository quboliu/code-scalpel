package layout

import (
	"context"
	"fmt"
	"math"
	"reflect"
	"strings"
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

// TestComputeFileGrainExcludesSymbols 是真实规模 bug 复现 + 修复门（M1 文件级粒度修复）。
// 造一张贴近真实 Neo4j 的图：150 包 / 450 文件（File 节点）+ 每文件 2 个符号（file 属性为空，
// 经 DECLARES 边归属到文件）+ Deleted 文件/符号；跨包连通**只来自符号间 CALLS 边**（逼出
// 「符号边必须上卷到文件级」否则文件碎成孤点）。
//
// 旧 buildFileGraph 会把 file 为空的符号按 "nofile:"+ID 各自成楼、全量喂 Louvain/forcemap
// → 定位出 level3 符号、区数爆炸（本测试在旧代码上 red）。修复后只摆文件 + 区、无 level3、
// 区数几十~百级、世界有界、社区不重叠、确定性、Deleted 不定位（green）。
func TestComputeFileGrainExcludesSymbols(t *testing.T) {
	const pkgCount, filesPerPkg = 150, 3
	g, liveFiles, deletedIDs := buildRealisticGraph(pkgCount, filesPerPkg)

	res, err := Compute(context.Background(), g, gridLayouter{}, Options{})
	if err != nil {
		t.Fatalf("Compute error: %v", err)
	}

	// 契约：有限 + 社区不重叠 + 卡片含于区域 + 边连通。
	if err := Validate(res, ValidateOptions{Tolerance: 1e-6}); err != nil {
		t.Fatalf("layout contract violated: %v", err)
	}

	// 1) level 分布：只摆 level2 文件 + level0 区，无 level3 符号。
	var nFile, nCommunity, nSymbol int
	for _, n := range res.Nodes {
		switch n.Level {
		case LevelFile:
			nFile++
		case LevelCommunity:
			nCommunity++
		case LevelSymbol:
			nSymbol++
		}
	}
	if nSymbol != 0 {
		t.Fatalf("符号被定位了 %d 个（level3），应为 0（楼 = File 节点，符号不摆）", nSymbol)
	}
	if nFile != liveFiles {
		t.Fatalf("被定位文件 = %d，want %d（活 File 节点数）", nFile, liveFiles)
	}

	// 2) Deleted 节点绝不定位。
	for _, id := range deletedIDs {
		if _, ok := res.Nodes[id]; ok {
			t.Fatalf("Deleted 节点 %s 被定位（应排除）", id)
		}
	}

	// 3) 区数几十~百级（符号边上卷到文件级后，文件按包链聚类，而非碎成 450 孤点）。
	regions := len(res.Communities)
	if regions <= 1 || regions >= liveFiles {
		t.Fatalf("区数 = %d，期望几十~百级（1 < 区数 < %d）；若 ~= 文件数说明上卷失败、文件碎成孤点",
			regions, liveFiles)
	}

	// 4) 世界有界（不再 19 万级爆炸）。
	minX, minY := math.Inf(1), math.Inf(1)
	maxX, maxY := math.Inf(-1), math.Inf(-1)
	for _, c := range res.Communities {
		b := c.Bounds
		minX, minY = math.Min(minX, b.X), math.Min(minY, b.Y)
		maxX, maxY = math.Max(maxX, b.Right()), math.Max(maxY, b.Bottom())
	}
	worldW, worldH := maxX-minX, maxY-minY
	if math.IsInf(worldW, 0) || math.IsInf(worldH, 0) || worldW <= 0 || worldH <= 0 {
		t.Fatalf("世界尺寸非法 %.0f x %.0f", worldW, worldH)
	}

	// 5) 区标签为包名（区标签源 = 主导包）。
	sawPkgLabel := false
	for _, c := range res.Communities {
		if len(c.PackageIDs) > 0 && strings.HasPrefix(c.PackageIDs[0], "pkg/") {
			sawPkgLabel = true
			break
		}
	}
	if !sawPkgLabel {
		t.Fatal("无社区以包名（pkg/...）为区标签")
	}

	// 6) 跨社区边（高速）存在——符号 CALLS 边确实上卷成了文件级/社区级连通。
	cross := 0
	for i := range res.EdgeRoutes {
		if res.EdgeRoutes[i].CrossCommunity {
			cross++
		}
	}
	if cross == 0 {
		t.Fatal("无跨社区边：符号边未上卷到文件级（上卷失败）")
	}

	// 7) 确定性：再跑一次，定位节点 + 社区必须逐一致。
	res2, err := Compute(context.Background(), g, gridLayouter{}, Options{})
	if err != nil {
		t.Fatalf("Compute（确定性复跑）error: %v", err)
	}
	if !reflect.DeepEqual(res.Nodes, res2.Nodes) {
		t.Fatal("非确定性：两次 Compute 的定位节点不一致")
	}
	if !reflect.DeepEqual(res.Communities, res2.Communities) {
		t.Fatal("非确定性：两次 Compute 的社区不一致")
	}

	t.Logf("[self-check] live files=%d positioned(file=%d community=%d symbol=%d) regions=%d world=%.0fx%.0f cross-edges=%d",
		liveFiles, nFile, nCommunity, nSymbol, regions, worldW, worldH, cross)
}

// buildRealisticGraph 造贴近真实 Neo4j 的图：File 节点 = 楼；符号 file 为空（经 DECLARES
// 归属到文件）；跨包连通只来自符号 CALLS 边（逼出符号边上卷）；含 Deleted 文件/符号。
// 返回图、活文件数、Deleted 节点 ID 列表。
func buildRealisticGraph(pkgCount, filesPerPkg int) (Graph, int, []string) {
	var nodes []Node
	var edges []Edge
	liveFiles := 0
	// 每文件第 0 个符号 id（包内 / 跨包连通锚点）。
	headSym := func(pkg int, file int) string { return fmt.Sprintf("sym:%03d_%d_0", pkg, file) }

	for p := 0; p < pkgCount; p++ {
		pkg := fmt.Sprintf("pkg/%03d", p)
		for f := 0; f < filesPerPkg; f++ {
			fileRel := fmt.Sprintf("%s/file_%d.go", pkg, f)
			fileNodeID := "file:" + fileRel
			nodes = append(nodes, Node{ID: fileNodeID, Kind: KindFile, Name: fmt.Sprintf("file_%d.go", f), PackageID: pkg, FileID: fileRel, FilePath: fileRel})
			liveFiles++
			// 每文件 2 个符号：file 属性为空（模拟真实数据），经 DECLARES 归属到文件。
			for s := 0; s < 2; s++ {
				symID := fmt.Sprintf("sym:%03d_%d_%d", p, f, s)
				nodes = append(nodes, Node{ID: symID, Kind: KindFunction, Name: symID, QualifiedName: pkg + "." + symID})
				edges = append(edges, Edge{SourceID: fileNodeID, TargetID: symID, Kind: "DECLARES", Weight: 1})
			}
		}
		// 包内连通（符号级）：f1/f2 的 head 符号调 f0 的 head 符号 → 上卷成包内文件边。
		for f := 1; f < filesPerPkg; f++ {
			edges = append(edges, Edge{SourceID: headSym(p, f), TargetID: headSym(p, 0), Kind: "CALLS", Weight: 3})
		}
		// 跨包连通（符号级）：本包 head 调上一包 head → 上卷成跨包文件边（包链 → 多包社区）。
		if p > 0 {
			edges = append(edges, Edge{SourceID: headSym(p, 0), TargetID: headSym(p-1, 0), Kind: "CALLS", Weight: 1})
		}
	}

	// Deleted 文件 + Deleted 符号（应被布局排除）。
	var deletedIDs []string
	for i := 0; i < 5; i++ {
		dfID := fmt.Sprintf("file:deleted/d_%d.go", i)
		nodes = append(nodes, Node{ID: dfID, Kind: KindFile, PackageID: "pkg/deleted", FileID: fmt.Sprintf("deleted/d_%d.go", i), FilePath: fmt.Sprintf("deleted/d_%d.go", i), Deleted: true})
		dsID := fmt.Sprintf("sym:deleted_%d", i)
		nodes = append(nodes, Node{ID: dsID, Kind: KindMethod, Name: dsID, Deleted: true})
		edges = append(edges, Edge{SourceID: dfID, TargetID: dsID, Kind: "DECLARES", Weight: 1})
		deletedIDs = append(deletedIDs, dfID, dsID)
	}

	return Graph{Nodes: nodes, Edges: edges}, liveFiles, deletedIDs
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
	// 楼 = File 节点（M1 修复后符号不成楼）：两个内聚社区——pkg/a 的 a1/a2、pkg/b 的 b1/b2，
	// 各自强连通且互不相连 → Louvain 稳定分两区。增量加 d.go 到 pkg/a（连 a1），只触动 A 区，
	// B 区（b1/b2）应冻结坐标。
	previous := &Result{
		Nodes: map[string]PositionedNode{
			"a1": {ID: "a1", X: 10, Y: 20, CommunityID: "c0000", FileID: "a1.go", PackageID: "pkg/a", Level: LevelFile},
			"a2": {ID: "a2", X: 30, Y: 40, CommunityID: "c0000", FileID: "a2.go", PackageID: "pkg/a", Level: LevelFile},
			"b1": {ID: "b1", X: 500, Y: 600, CommunityID: "c0001", FileID: "b1.go", PackageID: "pkg/b", Level: LevelFile},
			"b2": {ID: "b2", X: 520, Y: 640, CommunityID: "c0001", FileID: "b2.go", PackageID: "pkg/b", Level: LevelFile},
		},
		Communities: []Community{
			{ID: "c0000", AnchorX: 0, AnchorY: 0, PackageIDs: []string{"pkg/a"}, NodeCount: 2},
			{ID: "c0001", AnchorX: 400, AnchorY: 500, PackageIDs: []string{"pkg/b"}, NodeCount: 2},
		},
	}
	graph := Graph{
		Nodes: []Node{
			{ID: "a1", Kind: KindFile, PackageID: "pkg/a", FileID: "a1.go"},
			{ID: "a2", Kind: KindFile, PackageID: "pkg/a", FileID: "a2.go"},
			{ID: "b1", Kind: KindFile, PackageID: "pkg/b", FileID: "b1.go"},
			{ID: "b2", Kind: KindFile, PackageID: "pkg/b", FileID: "b2.go"},
			{ID: "d", Kind: KindFile, PackageID: "pkg/a", FileID: "d.go"},
		},
		Edges: []Edge{
			{SourceID: "a1", TargetID: "a2", Kind: "CALLS", Weight: 5},
			{SourceID: "d", TargetID: "a1", Kind: "CALLS", Weight: 5},
			{SourceID: "b1", TargetID: "b2", Kind: "CALLS", Weight: 5},
		},
	}
	result, err := ComputeIncremental(context.Background(), graph, gridLayouter{}, previous, IncrementalChangeSet{AddedNodeIDs: []string{"d"}}, Options{})
	if err != nil {
		t.Fatalf("ComputeIncremental() error = %v", err)
	}
	if result.FullRecompute {
		t.Fatal("ComputeIncremental() full recompute = true, want local recompute")
	}
	got := result.Nodes["b1"]
	want := previous.Nodes["b1"]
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
	// 楼 = File 节点（M1 修复后符号不成楼）：a/b/c 为三个不同包的文件。
	graph := Graph{
		Nodes: []Node{
			{ID: "a", Kind: KindFile, PackageID: "pkg/a", FileID: "a.go"},
			{ID: "b", Kind: KindFile, PackageID: "pkg/b", FileID: "b.go"},
			{ID: "c", Kind: KindFile, PackageID: "pkg/c", FileID: "c.go"},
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
