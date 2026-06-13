package layout

import (
	"math"
	"testing"
)

// TestTrunkRoutingStaysOrthogonalAtScale 是问题一（62 条干道全直连斜线）的回归测试：
// 构造 ≥20 社区、世界尺度放大到触发 maxGridCells 护栏的 fixture，断言全部干道
// ≥3 点、零斜线段、fallback 计数为 0。现有小图单测不暴露此 bug——本测试专堵
// 「小图自洽大图打架」（走廊窄于被粗化的网格分辨率 → A* 全 nil → 兜底直连）。
func TestTrunkRoutingStaysOrthogonalAtScale(t *testing.T) {
	opts := Options{}.withDefaults()

	// 5x5=25 社区，地块 10000×10000，社区间走廊 = CommunityMargin（240，紧贴排布）。
	// 巨大地块把世界尺度撑到 ~51000 → res 64 下 cells≈640k 触发护栏粗化。
	const n = 5
	const plot = 10000.0
	gap := opts.CommunityMargin
	step := plot + gap

	var comms []Community
	id := func(r, c int) string {
		return string(rune('a'+r)) + string(rune('a'+c))
	}
	for r := 0; r < n; r++ {
		for c := 0; c < n; c++ {
			comms = append(comms, Community{
				ID:     id(r, c),
				Bounds: Rect{X: float64(c) * step, Y: float64(r) * step, W: plot, H: plot},
			})
		}
	}

	// 聚合：每个社区与右、下邻居各一条跨区边（曼哈顿网状），≥62 对。
	var aggs []CommunityEdgeAggregate
	for r := 0; r < n; r++ {
		for c := 0; c < n; c++ {
			if c+1 < n {
				aggs = append(aggs, CommunityEdgeAggregate{CommunityA: id(r, c), CommunityB: id(r, c+1), SemanticClass: "call", Weight: 3})
			}
			if r+1 < n {
				aggs = append(aggs, CommunityEdgeAggregate{CommunityA: id(r, c), CommunityB: id(r+1, c), SemanticClass: "call", Weight: 3})
			}
		}
	}

	trunks, fallback := routeTrunks(cartResult{Communities: comms}, aggs, opts)
	if len(trunks) < 20 {
		t.Fatalf("干道数 = %d, want ≥20（fixture 规模不足）", len(trunks))
	}
	if fallback != 0 {
		t.Fatalf("fallback 计数 = %d, want 0（走廊被网格粗化封死 → 兜底直连）", fallback)
	}
	for _, tr := range trunks {
		pts := tr.Geometry.Points
		if len(pts) < 3 {
			t.Fatalf("干道 %s 仅 %d 点（直连斜线痕迹），want ≥3", tr.ID, len(pts))
		}
		for i := 0; i+1 < len(pts); i++ {
			dx := math.Abs(pts[i][0] - pts[i+1][0])
			dy := math.Abs(pts[i][1] - pts[i+1][1])
			if dx > 1e-6 && dy > 1e-6 {
				t.Fatalf("干道 %s 第 %d 段为斜线 %v->%v", tr.ID, i, pts[i], pts[i+1])
			}
		}
	}

	// 走廊保障：网格分辨率必须 ≤ 走廊/3，否则走廊无连续可走格。
	g := newGridForCommunities(comms, opts)
	if g.res > opts.CommunityMargin/3+1e-6 {
		t.Fatalf("网格分辨率 %.1f > 走廊/3 = %.1f（护栏粗化破坏拓扑）", g.res, opts.CommunityMargin/3)
	}
}

// TestOrthogonalAStarAvoidsObstacle 验证 A* 绕开障碍走正交路径。
func TestOrthogonalAStarAvoidsObstacle(t *testing.T) {
	g := newGrid(Rect{X: 0, Y: 0, W: 1000, H: 1000}, 50, 0)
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

// BenchmarkRouteTrunksAtScale 证明问题一根本解（resCap 不粗化 → 大网格）在
// dogfood 规模（~300 社区、世界 ~58000、网格 ~500k 格、60 干道）下仍在秒级完成。
func BenchmarkRouteTrunksAtScale(b *testing.B) {
	opts := Options{}.withDefaults()
	const cols = 18
	const rows = 17 // 306 社区
	const plot = 3000.0
	step := plot + opts.CommunityMargin

	var comms []Community
	for r := 0; r < rows; r++ {
		for c := 0; c < cols; c++ {
			comms = append(comms, Community{
				ID:     "c" + string(rune('A'+r)) + string(rune('A'+c)),
				Bounds: Rect{X: float64(c) * step, Y: float64(r) * step, W: plot, H: plot},
			})
		}
	}
	// 60 条干道：连接 comm[i]-comm[i+1]（行主序散布 → 跨网格长程路由，A* 最坏情形）。
	var aggs []CommunityEdgeAggregate
	for i := 0; i < 60 && i+1 < len(comms); i++ {
		aggs = append(aggs, CommunityEdgeAggregate{
			CommunityA: comms[i].ID, CommunityB: comms[i+1].ID, SemanticClass: "call", Weight: 2,
		})
	}
	g := newGridForCommunities(comms, opts)
	b.ReportMetric(float64(g.cols*g.rows), "gridcells")
	b.ReportMetric(g.res, "res")

	b.ResetTimer()
	for n := 0; n < b.N; n++ {
		trunks, fb := routeTrunks(cartResult{Communities: comms}, aggs, opts)
		if fb != 0 || len(trunks) != 60 {
			b.Fatalf("trunks=%d fallback=%d", len(trunks), fb)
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
