package graph

import (
	"math"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// grid2x2 造一个 2 列 × 2 行的网格对齐房间集（cellW=10 cellH=6 gapX=5 gapY=4，pitch 15/10）。
//
//	col0      col1
//	A(0,0)    B(15,0)     row0
//	C(0,10)   D(15,10)    row1
func grid2x2() map[string]layout.Rect {
	return map[string]layout.Rect{
		"A": {X: 0, Y: 0, W: 10, H: 6},
		"B": {X: 15, Y: 0, W: 10, H: 6},
		"C": {X: 0, Y: 10, W: 10, H: 6},
		"D": {X: 15, Y: 10, W: 10, H: 6},
	}
}

func TestNewFileRouter_Basic(t *testing.T) {
	if newFileRouter(map[string]layout.Rect{"A": {X: 0, Y: 0, W: 10, H: 6}}) != nil {
		t.Fatal("单房间应返回 nil 路由器")
	}
	fr := newFileRouter(grid2x2())
	if fr == nil {
		t.Fatal("2x2 网格应成功构造路由器")
	}
	// 列中心 X 应含 5、20（colCenter0/1）；行带 = 2，水平信道 ys = 3 条。
	if fr.ny != 3 {
		t.Fatalf("水平信道数 ny=%d，期望 3（行带 2 + 顶底）", fr.ny)
	}
	for _, id := range []string{"A", "B", "C", "D"} {
		if _, ok := fr.cx[id]; !ok {
			t.Fatalf("房间 %s 缺列中心", id)
		}
	}
	if fr.row["A"] != 0 || fr.row["C"] != 1 {
		t.Fatalf("行带索引错：A=%d C=%d", fr.row["A"], fr.row["C"])
	}
	if math.Abs(fr.cx["A"]-5) > 1e-6 || math.Abs(fr.cx["B"]-20) > 1e-6 {
		t.Fatalf("列中心错：A.cx=%.3f B.cx=%.3f（期望 5/20）", fr.cx["A"], fr.cx["B"])
	}
}

// findSeg 在 segs 里找端点≈(ax,ay)-(bx,by)（任一朝向）的段。
func findSeg(segs map[[4]int64]*latticeSeg, ax, ay, bx, by float64) *latticeSeg {
	match := func(p [2]float64, x, y float64) bool {
		return math.Abs(p[0]-x) < 0.05 && math.Abs(p[1]-y) < 0.05
	}
	for _, s := range segs {
		if (match(s.a, ax, ay) && match(s.b, bx, by)) || (match(s.a, bx, by) && match(s.b, ax, ay)) {
			return s
		}
	}
	return nil
}

func TestRoute_SharedDrivewayBundles(t *testing.T) {
	fr := newFileRouter(grid2x2())
	segs := map[[4]int64]*latticeSeg{}
	// A→C（同列竖直）与 A→D（拐到 col1）都从 A 底出，共用桩段 (5,6)-(5,8)。
	if fr.route("A", "C", "CALLS", segs) == nil {
		t.Fatal("A→C 路由失败")
	}
	if fr.route("A", "D", "CALLS", segs) == nil {
		t.Fatal("A→D 路由失败")
	}
	// chanBetween = (0+6 + 10)/2 = 8；A 底 = 6。共用桩 (5,6)-(5,8) flow 应为 2。
	stub := findSeg(segs, 5, 6, 5, 8)
	if stub == nil {
		t.Fatal("未找到 A 的共用出桩段 (5,6)-(5,8)")
	}
	if stub.flow != 2 {
		t.Fatalf("共用桩 flow=%d，期望 2（A→C 与 A→D 合并）", stub.flow)
	}
	if stub.byRel["CALLS"] != 2 {
		t.Fatalf("共用桩 CALLS 计数=%d，期望 2", stub.byRel["CALLS"])
	}
}

func TestRoute_HorizontalChannelBidirectional(t *testing.T) {
	fr := newFileRouter(grid2x2())
	segs := map[[4]int64]*latticeSeg{}
	// A→D 与 B→C 反向共用 y=8 横街 → 段 flow=2、净方向相消为 0。
	fr.route("A", "D", "CALLS", segs)
	fr.route("B", "C", "CALLS", segs)
	// 横街左半段 (5,8)-(12.5,8)。
	left := findSeg(segs, 5, 8, 12.5, 8)
	if left == nil {
		t.Fatal("未找到横街左半段 (5,8)-(12.5,8)")
	}
	if left.flow != 2 {
		t.Fatalf("横街段 flow=%d，期望 2（双向共用）", left.flow)
	}
	if left.netDir != 0 {
		t.Fatalf("横街段 netDir=%d，期望 0（一来一回相消）", left.netDir)
	}
}

func TestRoute_PolylineEndpoints(t *testing.T) {
	fr := newFileRouter(grid2x2())
	segs := map[[4]int64]*latticeSeg{}
	poly := fr.route("A", "D", "CALLS", segs)
	if len(poly) < 2 {
		t.Fatalf("折线点数=%d，过少", len(poly))
	}
	// 起点 = A 列中心、A 底沿 (5,6)；终点 = D 列中心、D 顶沿 (20,10)。
	if math.Abs(poly[0][0]-5) > 0.05 || math.Abs(poly[0][1]-6) > 0.05 {
		t.Fatalf("起点=%v，期望≈(5,6)", poly[0])
	}
	end := poly[len(poly)-1]
	if math.Abs(end[0]-20) > 0.05 || math.Abs(end[1]-10) > 0.05 {
		t.Fatalf("终点=%v，期望≈(20,10)", end)
	}
}

func TestRoute_Deterministic(t *testing.T) {
	run := func() map[[4]int64]*latticeSeg {
		fr := newFileRouter(grid2x2())
		segs := map[[4]int64]*latticeSeg{}
		for _, e := range [][3]string{{"A", "C", "CALLS"}, {"A", "D", "RETURNS"}, {"B", "D", "CALLS"}, {"B", "C", "IMPLEMENTS"}} {
			fr.route(e[0], e[1], e[2], segs)
		}
		return segs
	}
	s1, s2 := run(), run()
	if len(s1) != len(s2) {
		t.Fatalf("两次段数不一致：%d vs %d", len(s1), len(s2))
	}
	for k, a := range s1 {
		b, ok := s2[k]
		if !ok || a.flow != b.flow || a.netDir != b.netDir {
			t.Fatalf("段 %v 不确定：%+v vs %+v", k, a, b)
		}
	}
}

func TestBuildBundleFeatures(t *testing.T) {
	fr := newFileRouter(grid2x2())
	segs := map[[4]int64]*latticeSeg{}
	fr.route("A", "D", "CALLS", segs)
	fr.route("B", "C", "RETURNS", segs)
	proj := projection{cx: 0, cy: 0, scale: 1}
	feats := buildBundleFeatures("intra", "file.go", segs, proj)
	if len(feats) == 0 {
		t.Fatal("无 bundle 要素")
	}
	for _, f := range feats {
		if f.Properties["kind"] != "bundle" || f.Properties["scope"] != "intra" {
			t.Fatalf("要素属性错：%+v", f.Properties)
		}
		if _, ok := f.Properties["flow"]; !ok {
			t.Fatal("bundle 缺 flow 属性")
		}
		if _, ok := f.Properties["domRel"]; !ok {
			t.Fatal("bundle 缺 domRel 属性")
		}
	}
	// 确定性：两次 emit 顺序/ID 一致。
	feats2 := buildBundleFeatures("intra", "file.go", segs, proj)
	if len(feats) != len(feats2) {
		t.Fatalf("两次要素数不一致：%d vs %d", len(feats), len(feats2))
	}
	for i := range feats {
		if feats[i].ID != feats2[i].ID {
			t.Fatalf("要素顺序不确定：%s vs %s", feats[i].ID, feats2[i].ID)
		}
	}
}

func TestDominantRel(t *testing.T) {
	if got := dominantRel(map[string]int{"CALLS": 3, "RETURNS": 1}); got != "CALLS" {
		t.Fatalf("dominantRel=%s，期望 CALLS", got)
	}
	// tie 取字典序最小。
	if got := dominantRel(map[string]int{"RETURNS": 2, "CALLS": 2}); got != "CALLS" {
		t.Fatalf("tie dominantRel=%s，期望 CALLS", got)
	}
}
