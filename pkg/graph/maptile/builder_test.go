package maptile

import (
	"context"
	"fmt"
	"testing"


	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout/layouttest"
)

// fixtureGraph 造一个多社区小图：3 个包，每包数个文件 + 函数，含跨包调用。
func fixtureGraph() layout.Graph {
	var nodes []layout.Node
	var edges []layout.Edge
	pkgs := []string{"pkg/a", "pkg/b", "pkg/c"}
	for _, pkg := range pkgs {
		nodes = append(nodes, layout.Node{ID: pkg, Kind: layout.KindPackage, Name: pkg, QualifiedName: pkg, PackageID: pkg})
		for f := 0; f < 4; f++ {
			file := fmt.Sprintf("%s/file_%d.go", pkg, f)
			nodes = append(nodes, layout.Node{ID: "file:" + file, Kind: layout.KindFile, Name: file, PackageID: pkg, FileID: file, FilePath: file})
			for s := 0; s < 5; s++ {
				nodes = append(nodes, layout.Node{
					ID:            fmt.Sprintf("fn:%s:%d:%d", pkg, f, s),
					Kind:          layout.KindFunction,
					Name:          fmt.Sprintf("Fn%d%d", f, s),
					QualifiedName: fmt.Sprintf("%s.Fn%d%d", pkg, f, s),
					PackageID:     pkg, FileID: file, FilePath: file,
				})
			}
		}
	}
	// 区内 + 跨区调用边。
	for i := 0; i < len(nodes); i++ {
		if nodes[i].Kind != layout.KindFunction {
			continue
		}
		dst := nodes[(i*7+3)%len(nodes)]
		if dst.Kind != layout.KindFunction {
			continue
		}
		edges = append(edges, layout.Edge{SourceID: nodes[i].ID, TargetID: dst.ID, Kind: "CALLS", Weight: 1})
	}
	return layout.Graph{Nodes: nodes, Edges: edges}
}

func buildFixture(t *testing.T) (*layout.Result, *BuildOutput) {
	t.Helper()
	g := fixtureGraph()
	res, err := layout.Compute(context.Background(), g, layouttest.New(), layout.Options{})
	if err != nil {
		t.Fatalf("layout.Compute: %v", err)
	}
	out, err := Build(context.Background(), BuildInput{
		ProjectID:     "proj-1",
		LayoutVersion: "v1",
		Result:        res,
		Opts:          Options{},
	})
	if err != nil {
		t.Fatalf("maptile.Build: %v", err)
	}
	return res, out
}

func TestBuildProducesManifestAndTiles(t *testing.T) {
	res, out := buildFixture(t)

	if out.Manifest == nil {
		t.Fatal("nil manifest")
	}
	if out.Manifest.GetLayoutVersion() != "v1" {
		t.Fatalf("manifest version = %q", out.Manifest.GetLayoutVersion())
	}
	if len(out.Manifest.GetLods()) != 3 {
		t.Fatalf("expected 3 lods, got %v", out.Manifest.GetLods())
	}
	low := out.Manifest.GetLowClarity()
	containers := low.GetContainers()
	if len(containers.GetId()) == 0 {
		t.Fatal("low clarity layer has no containers")
	}
	if len(containers.GetId()) != len(res.Communities) {
		t.Fatalf("low clarity containers=%d, want %d", len(containers.GetId()), len(res.Communities))
	}
	// 容器 tab 元信息（名字 + 层级）齐备，且各列等长（R2 一等化）。
	if len(containers.GetLabel()) != len(containers.GetId()) || len(containers.GetLevel()) != len(containers.GetId()) ||
		len(containers.GetW()) != len(containers.GetId()) || len(containers.GetFileCount()) != len(containers.GetId()) {
		t.Fatalf("container columns ragged: id=%d label=%d level=%d w=%d files=%d",
			len(containers.GetId()), len(containers.GetLabel()), len(containers.GetLevel()),
			len(containers.GetW()), len(containers.GetFileCount()))
	}
	for i, lbl := range containers.GetLabel() {
		if lbl == "" {
			t.Fatalf("container %d (%s) has empty tab label", i, containers.GetId()[i])
		}
		if containers.GetLevel()[i] != int32(layout.LevelCommunity) {
			t.Fatalf("container %d level=%d, want community", i, containers.GetLevel()[i])
		}
	}
	if len(out.Tiles) == 0 {
		t.Fatal("no tiles produced")
	}

	// LOD2 至少有一个瓦片带文件卡片 + 区内边路由（带 bendpoints/端口/箭头/语义类）。
	var z2Cards, z2Edges int
	sawTitle, sawArrow, sawClass, sawPorts := false, false, false, false
	for _, tl := range out.Tiles {
		if tl.GetLod() != LODBlock {
			t.Fatalf("unexpected tile lod=%d (R2 仅 z2 出瓦片)", tl.GetLod())
		}
		cards := tl.GetCards()
		z2Cards += len(cards.GetId())
		for _, ttl := range cards.GetTitle() {
			if ttl != "" {
				sawTitle = true
			}
		}
		// 卡片列等长。
		if len(cards.GetSubtitle()) != len(cards.GetId()) || len(cards.GetSymbolCount()) != len(cards.GetId()) {
			t.Fatalf("card columns ragged: id=%d subtitle=%d symbols=%d",
				len(cards.GetId()), len(cards.GetSubtitle()), len(cards.GetSymbolCount()))
		}
		ed := tl.GetEdges()
		nEdges := len(ed.GetOffset())
		if nEdges > 0 {
			nEdges-- // offset 长度 = 边数 + 1
		}
		z2Edges += nEdges
		// 边列等长 + 折线 bendpoints/端口/箭头/语义类齐备。
		if len(ed.GetArrow()) != nEdges || len(ed.GetSemanticClass()) != nEdges ||
			len(ed.GetSourcePortX()) != nEdges || len(ed.GetSourceId()) != nEdges {
			t.Fatalf("edge columns ragged: edges=%d arrow=%d class=%d port=%d src=%d",
				nEdges, len(ed.GetArrow()), len(ed.GetSemanticClass()), len(ed.GetSourcePortX()), len(ed.GetSourceId()))
		}
		if len(ed.GetPoints()) >= 4 {
			sawPorts = true // 至少一条边有 ≥2 点的折线（含 bendpoints 端点）
		}
		for _, cls := range ed.GetSemanticClass() {
			if cls != "" {
				sawClass = true
			}
		}
		for _, a := range ed.GetArrow() {
			if a != 0 {
				sawArrow = true
			}
		}
	}
	if z2Cards == 0 {
		t.Fatal("no z2 file cards")
	}
	if z2Edges == 0 {
		t.Fatal("no z2 edge routes materialized")
	}
	if !sawTitle {
		t.Fatal("no card carried a title")
	}
	if !sawClass {
		t.Fatal("no edge carried a semantic class")
	}
	if !sawArrow {
		t.Fatal("no edge carried an arrow direction")
	}
	if !sawPorts {
		t.Fatal("no edge carried a polyline")
	}

	// manifest cell_index 与瓦片集合一致。
	indexed := 0
	for _, ci := range out.Manifest.GetCellIndex() {
		indexed += len(ci.GetCellX())
	}
	if indexed != len(out.Tiles) {
		t.Fatalf("cell_index entries=%d, tiles=%d", indexed, len(out.Tiles))
	}

	// manifest 仅暴露 z2 网格（z0/z1 走低清永驻层，R2 退役 z1 瓦片）。
	if _, ok := out.Manifest.GetGrids()[LODBlock]; !ok {
		t.Fatal("manifest missing z2 grid")
	}
	if _, ok := out.Manifest.GetGrids()[LODDistrict]; ok {
		t.Fatal("manifest still has z1 grid (R2 应退役 z1 瓦片)")
	}
}

func TestBuildLayoutContract(t *testing.T) {
	res, out := buildFixture(t)
	if out.Stats.IntraEdgeCount == 0 && out.Stats.InterEdgeCount == 0 {
		t.Fatal("no edge routes bucketed")
	}
	// 布局自身契约：节点零重叠 + 卡片含于容器 + 边路由正交（D10 修订 R）。
	if err := layout.Validate(res, layout.ValidateOptions{Tolerance: 1e-6}); err != nil {
		t.Fatalf("layout contract violated: %v", err)
	}
}

// TestBuildLODSplit 断言 LOD 切分：社区内边落 z2 瓦片、社区间边落低清层（以 res.EdgeRoutes
// 为 ground truth 对账）；z2 瓦片内边全为社区内边、卡片全为 file 层。
func TestBuildLODSplit(t *testing.T) {
	res, out := buildFixture(t)

	wantInter, wantIntra := 0, 0
	for _, e := range res.EdgeRoutes {
		if e.CrossCommunity {
			wantInter++
		} else if len(e.Points) >= 2 {
			wantIntra++
		}
	}

	lowEdges := out.Manifest.GetLowClarity().GetEdges()
	gotInter := len(lowEdges.GetOffset())
	if gotInter > 0 {
		gotInter--
	}
	if gotInter != wantInter {
		t.Fatalf("low clarity inter edges=%d, want %d", gotInter, wantInter)
	}

	gotIntra := 0
	for _, tl := range out.Tiles {
		ed := tl.GetEdges()
		n := len(ed.GetOffset())
		if n > 0 {
			n--
		}
		gotIntra += n
		for i, cc := range ed.GetCrossCommunity() {
			if cc {
				t.Fatalf("z2 tile (%d,%d) edge %d is cross_community (应进低清层)", tl.GetCellX(), tl.GetCellY(), i)
			}
		}
		for i, lv := range tl.GetCards().GetLevel() {
			if lv != int32(layout.LevelFile) {
				t.Fatalf("z2 tile card %d level=%d, want file", i, lv)
			}
		}
	}
	if gotIntra != wantIntra {
		t.Fatalf("z2 intra edges=%d, want %d", gotIntra, wantIntra)
	}
}

// TestBuildLowClarityInterEdges 用手工 Result（2 社区 + 1 社区内边 + 1 社区间边）专门验证
// 社区间边路由进低清层、社区对字典序、端点 id 保留；社区内边进 z2 瓦片。绕开 Louvain
// 对社区数的不确定性，确定性覆盖跨社区路径。
func TestBuildLowClarityInterEdges(t *testing.T) {
	res := &layout.Result{
		Nodes: map[string]layout.PositionedNode{},
		Communities: []layout.Community{
			{ID: "c0000", PackageIDs: []string{"pkg/a"}, NodeCount: 4, Bounds: layout.Rect{X: 0, Y: 0, W: 100, H: 100}},
			{ID: "c0001", PackageIDs: []string{"pkg/b"}, NodeCount: 2, Bounds: layout.Rect{X: 200, Y: 0, W: 100, H: 100}},
		},
		Blocks: []layout.FileBlock{
			{FileID: "pkg/a/f1.go", CommunityID: "c0000", PackageID: "pkg/a", Rect: layout.Rect{X: 10, Y: 10, W: 30, H: 20}, SymbolCount: 3, AreaTier: 2},
			{FileID: "pkg/a/f2.go", CommunityID: "c0000", PackageID: "pkg/a", Rect: layout.Rect{X: 50, Y: 10, W: 30, H: 20}, SymbolCount: 1, AreaTier: 1},
			{FileID: "pkg/b/f1.go", CommunityID: "c0001", PackageID: "pkg/b", Rect: layout.Rect{X: 210, Y: 10, W: 30, H: 20}, SymbolCount: 2, AreaTier: 1},
		},
		EdgeRoutes: []layout.EdgeRoute{
			{SourceID: "pkg/a/f1.go", TargetID: "pkg/a/f2.go", SemanticClass: "call", CrossCommunity: false,
				Points: [][2]float64{{25, 20}, {65, 20}}, SourcePort: [2]float64{40, 20}, TargetPort: [2]float64{50, 20}, Arrow: 1, Weight: 2, CornerRadius: 12},
			{SourceID: "c0000", TargetID: "c0001", SemanticClass: "call", CrossCommunity: true,
				Points: [][2]float64{{50, 50}, {250, 50}}, SourcePort: [2]float64{100, 50}, TargetPort: [2]float64{200, 50}, Arrow: 1, Weight: 5, CommunityA: "c0000", CommunityB: "c0001", CornerRadius: 12},
		},
		Stats: layout.Stats{NodeCount: 6, FileCount: 3, CommunityCount: 2, EdgeRouteCount: 2},
	}

	out, err := Build(context.Background(), BuildInput{ProjectID: "p", LayoutVersion: "v1", Result: res, Opts: Options{}})
	if err != nil {
		t.Fatalf("Build: %v", err)
	}

	low := out.Manifest.GetLowClarity()
	if got := len(low.GetContainers().GetId()); got != 2 {
		t.Fatalf("containers=%d, want 2", got)
	}
	le := low.GetEdges()
	nInter := len(le.GetOffset())
	if nInter > 0 {
		nInter--
	}
	if nInter != 1 {
		t.Fatalf("low clarity inter edges=%d, want 1", nInter)
	}
	if !le.GetCrossCommunity()[0] {
		t.Fatal("low clarity edge not cross_community")
	}
	if le.GetCommunityA()[0] != "c0000" || le.GetCommunityB()[0] != "c0001" {
		t.Fatalf("community pair = %q,%q, want c0000,c0001", le.GetCommunityA()[0], le.GetCommunityB()[0])
	}
	if le.GetSourceId()[0] != "c0000" || le.GetTargetId()[0] != "c0001" {
		t.Fatalf("inter edge endpoints = %q,%q", le.GetSourceId()[0], le.GetTargetId()[0])
	}
	if le.GetWeight()[0] != 5 {
		t.Fatalf("inter edge weight = %d, want 5", le.GetWeight()[0])
	}

	// 社区内边进 z2 瓦片，cross_community=false，端点 = 文件 id。
	intra := 0
	for _, tl := range out.Tiles {
		ed := tl.GetEdges()
		n := len(ed.GetOffset())
		if n > 0 {
			n--
		}
		for i := 0; i < n; i++ {
			if ed.GetCrossCommunity()[i] {
				t.Fatal("z2 tile carries a cross_community edge")
			}
			if ed.GetSourceId()[i] != "pkg/a/f1.go" || ed.GetTargetId()[i] != "pkg/a/f2.go" {
				t.Fatalf("z2 edge endpoints = %q,%q", ed.GetSourceId()[i], ed.GetTargetId()[i])
			}
		}
		intra += n
	}
	if intra != 1 {
		t.Fatalf("z2 intra edges=%d, want 1", intra)
	}
}

// TestBuildLabelKinds 断言标签分档：社区标签 kind=container、卡片标签 kind=card、
// 边标签 kind=edge，且 min_lod 与 kind 自洽。
func TestBuildLabelKinds(t *testing.T) {
	_, out := buildFixture(t)

	cl := out.Manifest.GetCommunityLabels()
	if len(cl.GetText()) == 0 {
		t.Fatal("no community labels")
	}
	for i, k := range cl.GetKind() {
		if k != labelContainer {
			t.Fatalf("community label %d kind=%d, want container", i, k)
		}
		if cl.GetMinLod()[i] != LODOverview {
			t.Fatalf("community label %d min_lod=%d, want overview", i, cl.GetMinLod()[i])
		}
	}

	sawCard, sawEdge := false, false
	for _, tl := range out.Tiles {
		lbl := tl.GetLabels()
		// 各标签列等长。
		if len(lbl.GetKind()) != len(lbl.GetText()) || len(lbl.GetMinLod()) != len(lbl.GetText()) {
			t.Fatalf("label columns ragged: text=%d kind=%d minlod=%d",
				len(lbl.GetText()), len(lbl.GetKind()), len(lbl.GetMinLod()))
		}
		for i, k := range lbl.GetKind() {
			switch k {
			case labelCard:
				sawCard = true
			case labelEdge:
				sawEdge = true
			default:
				t.Fatalf("z2 tile label %d kind=%d, want card or edge", i, k)
			}
			if lbl.GetMinLod()[i] != LODBlock {
				t.Fatalf("z2 tile label %d min_lod=%d, want block", i, lbl.GetMinLod()[i])
			}
		}
	}
	if !sawCard {
		t.Fatal("no card labels placed")
	}
	if !sawEdge {
		t.Fatal("no edge labels placed")
	}
}

func TestBuildDeterministic(t *testing.T) {
	_, a := buildFixture(t)
	_, b := buildFixture(t)

	ma, _ := Marshal(a.Manifest)
	mb, _ := Marshal(b.Manifest)
	if string(ma) != string(mb) {
		t.Fatal("manifest not deterministic")
	}
	if len(a.Tiles) != len(b.Tiles) {
		t.Fatalf("tile count differs: %d vs %d", len(a.Tiles), len(b.Tiles))
	}
	for i := range a.Tiles {
		ta, _ := Marshal(a.Tiles[i])
		tb, _ := Marshal(b.Tiles[i])
		if string(ta) != string(tb) {
			t.Fatalf("tile %d not deterministic", i)
		}
	}
}
