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

func TestMergeTrunksReusesFrozenPairGeometry(t *testing.T) {
	previous := []Trunk{
		{ID: "c0|c1", CommunityA: "c0", CommunityB: "c1", Geometry: Polyline{Points: [][2]float64{{0, 0}, {10, 0}}}},
		{ID: "c2|c3", CommunityA: "c2", CommunityB: "c3", Geometry: Polyline{Points: [][2]float64{{0, 0}, {20, 0}}}},
	}
	current := []Trunk{
		{ID: "c0|c1", CommunityA: "c0", CommunityB: "c1", Geometry: Polyline{Points: [][2]float64{{0, 0}, {99, 0}}}},
		{ID: "c2|c3", CommunityA: "c2", CommunityB: "c3", Geometry: Polyline{Points: [][2]float64{{0, 0}, {88, 0}}}},
	}
	affected := map[string]bool{"c1": true} // 触及 c0|c1，不触及 c2|c3。

	got := mergeTrunksByCommunity(previous, current, affected)
	byID := map[string]Trunk{}
	for _, tk := range got {
		byID[tk.ID] = tk
	}
	if byID["c0|c1"].Geometry.Points[1][0] != 99 {
		t.Fatalf("affected trunk c0|c1 should use current geometry")
	}
	if byID["c2|c3"].Geometry.Points[1][0] != 20 {
		t.Fatalf("frozen trunk c2|c3 should reuse previous geometry")
	}
}
