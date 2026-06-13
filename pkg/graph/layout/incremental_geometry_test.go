package layout

import "testing"

func TestMergeBlocksReusesFrozenCommunityGeometry(t *testing.T) {
	previous := []FileBlock{
		{FileID: "a.go", CommunityID: "c0", Rect: Rect{X: 0, Y: 0, W: 100, H: 100}, AreaTier: 2},
		{FileID: "b.go", CommunityID: "c1", Rect: Rect{X: 500, Y: 0, W: 100, H: 100}, AreaTier: 3},
	}
	// current 把两个社区的街区几何都挪动了。
	current := []FileBlock{
		{FileID: "a.go", CommunityID: "c0", Rect: Rect{X: 7, Y: 7, W: 120, H: 120}, AreaTier: 4},
		{FileID: "b.go", CommunityID: "c1", Rect: Rect{X: 999, Y: 9, W: 120, H: 120}, AreaTier: 4},
	}
	affected := map[string]bool{"c1": true} // 仅 c1 受影响。

	got := mergeBlocksByCommunity(previous, current, affected)
	byFile := map[string]FileBlock{}
	for _, b := range got {
		byFile[b.FileID] = b
	}
	// 冻结社区 c0 → 复用 previous 几何。
	if byFile["a.go"].Rect != (Rect{X: 0, Y: 0, W: 100, H: 100}) || byFile["a.go"].AreaTier != 2 {
		t.Fatalf("frozen block a.go not reused: %+v", byFile["a.go"])
	}
	// 受影响社区 c1 → 取 current 新几何。
	if byFile["b.go"].Rect != (Rect{X: 999, Y: 9, W: 120, H: 120}) || byFile["b.go"].AreaTier != 4 {
		t.Fatalf("affected block b.go not from current: %+v", byFile["b.go"])
	}
}

func TestMergeEdgeRoutesReusesFrozenPairGeometry(t *testing.T) {
	// 社区间边路由：用 CommunityA/B 判定复用，不依赖 nodes 反查。
	previous := []EdgeRoute{
		{SourceID: "c0", TargetID: "c1", SemanticClass: "call", CrossCommunity: true, CommunityA: "c0", CommunityB: "c1", Points: [][2]float64{{0, 0}, {10, 0}}},
		{SourceID: "c2", TargetID: "c3", SemanticClass: "call", CrossCommunity: true, CommunityA: "c2", CommunityB: "c3", Points: [][2]float64{{0, 0}, {20, 0}}},
	}
	current := []EdgeRoute{
		{SourceID: "c0", TargetID: "c1", SemanticClass: "call", CrossCommunity: true, CommunityA: "c0", CommunityB: "c1", Points: [][2]float64{{0, 0}, {99, 0}}},
		{SourceID: "c2", TargetID: "c3", SemanticClass: "call", CrossCommunity: true, CommunityA: "c2", CommunityB: "c3", Points: [][2]float64{{0, 0}, {88, 0}}},
	}
	affected := map[string]bool{"c1": true} // 触及 c0|c1，不触及 c2|c3。

	got := mergeEdgeRoutesByCommunity(previous, current, nil, nil, affected)
	byKey := map[string]EdgeRoute{}
	for _, e := range got {
		byKey[e.SourceID+"->"+e.TargetID] = e
	}
	if byKey["c0->c1"].Points[1][0] != 99 {
		t.Fatalf("affected route c0->c1 should use current geometry, got %+v", byKey["c0->c1"].Points)
	}
	if byKey["c2->c3"].Points[1][0] != 20 {
		t.Fatalf("frozen route c2->c3 should reuse previous geometry, got %+v", byKey["c2->c3"].Points)
	}
}

func TestMergeEdgeRoutesReusesIntraByNodeCommunity(t *testing.T) {
	// 社区内边路由：用端点节点所属社区判定复用。
	prevNodes := map[string]PositionedNode{
		"a.go": {ID: "a.go", CommunityID: "c0"}, "b.go": {ID: "b.go", CommunityID: "c0"},
		"x.go": {ID: "x.go", CommunityID: "c1"}, "y.go": {ID: "y.go", CommunityID: "c1"},
	}
	curNodes := prevNodes
	previous := []EdgeRoute{
		{SourceID: "a.go", TargetID: "b.go", SemanticClass: "call", Points: [][2]float64{{0, 0}, {10, 0}}},
		{SourceID: "x.go", TargetID: "y.go", SemanticClass: "call", Points: [][2]float64{{0, 0}, {20, 0}}},
	}
	current := []EdgeRoute{
		{SourceID: "a.go", TargetID: "b.go", SemanticClass: "call", Points: [][2]float64{{0, 0}, {99, 0}}},
		{SourceID: "x.go", TargetID: "y.go", SemanticClass: "call", Points: [][2]float64{{0, 0}, {88, 0}}},
	}
	affected := map[string]bool{"c1": true} // c0 冻结，c1 受影响。

	got := mergeEdgeRoutesByCommunity(previous, current, prevNodes, curNodes, affected)
	byKey := map[string]EdgeRoute{}
	for _, e := range got {
		byKey[e.SourceID+"->"+e.TargetID] = e
	}
	if byKey["a.go->b.go"].Points[1][0] != 10 {
		t.Fatalf("frozen intra route a->b should reuse previous, got %+v", byKey["a.go->b.go"].Points)
	}
	if byKey["x.go->y.go"].Points[1][0] != 88 {
		t.Fatalf("affected intra route x->y should use current, got %+v", byKey["x.go->y.go"].Points)
	}
}
