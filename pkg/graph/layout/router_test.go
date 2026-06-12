package layout

import "testing"

// TestOrthogonalAStarAvoidsObstacle 验证 A* 绕开障碍走正交路径。
func TestOrthogonalAStarAvoidsObstacle(t *testing.T) {
	g := newGrid(Rect{X: 0, Y: 0, W: 1000, H: 1000}, 50)
	// 在中间竖一堵墙（留出底部缺口）。
	g.blockRect(Rect{X: 480, Y: 0, W: 40, H: 800}, 0)
	path := g.route([2]float64{100, 400}, [2]float64{900, 400}, Rect{}, Rect{}, 1.5)
	if len(path) == 0 {
		t.Fatal("A* 未找到绕行路径")
	}
	// 路径不得穿墙：任何顶点落在墙体格子内即失败。
	wall := Rect{X: 480, Y: 0, W: 40, H: 800}
	for _, p := range path {
		if pointInRect(p[0], p[1], shrink(wall, 1)) {
			t.Fatalf("路径点 %v 落在墙体内", p)
		}
	}
}

// TestBuildAndComposeRouteCrossCommunity 验证三段式（街道-匝道-干道）固化与组装（D5）。
func TestBuildAndComposeRouteCrossCommunity(t *testing.T) {
	trunk := Trunk{
		ID:         "c0|c1",
		CommunityA: "c0",
		CommunityB: "c1",
		PortA:      [2]float64{100, 0},
		PortB:      [2]float64{200, 0},
		Geometry:   Polyline{Points: [][2]float64{{100, 0}, {150, 0}, {200, 0}}, CornerRadius: 24},
	}
	trunks := map[string]Trunk{trunk.ID: trunk}
	src := PositionedNode{ID: "s", X: 50, Y: 50, CommunityID: "c0"}
	dst := PositionedNode{ID: "d", X: 250, Y: 80, CommunityID: "c1"}

	route := BuildEdgeRoute(src, dst, "call", trunks)
	if !route.CrossCommunity {
		t.Fatal("跨区边应标记 CrossCommunity")
	}
	if len(route.Segments) != 5 {
		t.Fatalf("跨区边应为 5 段，得 %d", len(route.Segments))
	}
	if route.Segments[2].Kind != SegTrunk || route.Segments[2].TrunkID != trunk.ID {
		t.Fatalf("中段应为干道引用，得 %+v", route.Segments[2])
	}

	poly := ComposeRoute(route, trunks)
	if len(poly.Points) < 2 {
		t.Fatalf("组装折线点数不足: %+v", poly)
	}
	// 首点应为源、末点应为目标。
	if poly.Points[0] != [2]float64{src.X, src.Y} {
		t.Fatalf("首点 = %v, want 源 %v", poly.Points[0], [2]float64{src.X, src.Y})
	}
	if poly.Points[len(poly.Points)-1] != [2]float64{dst.X, dst.Y} {
		t.Fatalf("末点 = %v, want 目标 %v", poly.Points[len(poly.Points)-1], [2]float64{dst.X, dst.Y})
	}
}

func TestBuildRouteSameCommunity(t *testing.T) {
	src := PositionedNode{ID: "s", X: 0, Y: 0, CommunityID: "c0"}
	dst := PositionedNode{ID: "d", X: 100, Y: 100, CommunityID: "c0"}
	route := BuildEdgeRoute(src, dst, "call", nil)
	if route.CrossCommunity {
		t.Fatal("同社区边不应跨区")
	}
	if len(route.Segments) != 1 || route.Segments[0].Kind != SegStreet {
		t.Fatalf("同社区边应为单街道段，得 %+v", route.Segments)
	}
}

func TestBorderPortOnRectBoundary(t *testing.T) {
	r := Rect{X: 0, Y: 0, W: 100, H: 100}
	// 朝正右方 → 落在右边界中点。
	p := borderPort(r, 1000, 50)
	if p[0] != 100 {
		t.Fatalf("朝右匝道口 x = %v, want 100", p[0])
	}
}
