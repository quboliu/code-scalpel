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

// 直接测累加机制（共享中段合并 = bundling）。与 route() 解耦，不受倒角影响——倒角是几何美化，
// bundling 的内核是 accumulateSeg 的规范化合并。
func TestAccumulate_SharedSegmentBundles(t *testing.T) {
	segs := map[[4]int64]*latticeSeg{}
	// 两条折线共用中段 (10,0)-(20,0)。
	accumulatePoly(segs, [][2]float64{{0, 0}, {10, 0}, {20, 0}}, "CALLS", false)
	accumulatePoly(segs, [][2]float64{{10, 0}, {20, 0}, {20, 10}}, "CALLS", false)
	s := findSeg(segs, 10, 0, 20, 0)
	if s == nil {
		t.Fatal("未找到共用中段 (10,0)-(20,0)")
	}
	if s.flow != 2 {
		t.Fatalf("共用段 flow=%d，期望 2（两折线合并 = bundling）", s.flow)
	}
	if s.byRel["CALLS"] != 2 {
		t.Fatalf("共用段 CALLS=%d，期望 2", s.byRel["CALLS"])
	}
}

func TestAccumulate_Bidirectional(t *testing.T) {
	segs := map[[4]int64]*latticeSeg{}
	accumulatePoly(segs, [][2]float64{{0, 0}, {10, 0}}, "CALLS", false)   // →
	accumulatePoly(segs, [][2]float64{{10, 0}, {0, 0}}, "RETURNS", false) // ←
	s := findSeg(segs, 0, 0, 10, 0)
	if s == nil || s.flow != 2 {
		t.Fatalf("双向共用段 flow=%v，期望 2", s)
	}
	if s.netDir != 0 {
		t.Fatalf("双向 netDir=%d，期望 0（一来一回相消）", s.netDir)
	}
}

// route() 在网格上确能产生共享横街（端到端，含倒角）：A→D 与 B→C 反向过 y=8 横街，
// 倒角后仍共用中段（倒角按段长比例回切，切点与来向无关 → 直线中段重合）。
func TestRoute_SharedChannelAfterFillet(t *testing.T) {
	fr := newFileRouter(grid2x2())
	segs := map[[4]int64]*latticeSeg{}
	fr.route("A", "D", "CALLS", segs)
	fr.route("B", "C", "CALLS", segs)
	// 扫描 y≈8 的横段，应存在 flow==2 的共享中段（坐标因倒角回切，不写死）。
	var shared *latticeSeg
	for _, s := range segs {
		horiz := math.Abs(s.a[1]-s.b[1]) < 0.05 && math.Abs(s.a[1]-8) < 0.05
		if horiz && s.flow == 2 {
			shared = s
			break
		}
	}
	if shared == nil {
		t.Fatal("倒角后未找到 y=8 横街的 flow=2 共享中段（bundling 应保持）")
	}
}

func TestFilletPolyline(t *testing.T) {
	// L 形拐角 (0,0)->(10,0)->(10,10)：拐点应被圆弧替换、端点保持、点数增多。
	poly := [][2]float64{{0, 0}, {10, 0}, {10, 10}}
	out := filletPolyline(poly, 0.35, 100)
	if len(out) <= len(poly) {
		t.Fatalf("倒角应增点，got %d", len(out))
	}
	if out[0] != poly[0] || out[len(out)-1] != poly[len(poly)-1] {
		t.Fatal("倒角须保持首末端点")
	}
	for _, p := range out {
		if p == [2]float64{10, 0} {
			t.Fatal("尖角顶点应被圆弧替换，不应原样出现")
		}
	}
	// 共线不倒角。
	straight := filletPolyline([][2]float64{{0, 0}, {5, 0}, {10, 0}}, 0.35, 100)
	if len(straight) != 3 {
		t.Fatalf("共线不应倒角，got %d 点", len(straight))
	}
	// 退化（<3 点）原样返回。
	if len(filletPolyline([][2]float64{{0, 0}, {1, 1}}, 0.35, 100)) != 2 {
		t.Fatal("<3 点应原样返回")
	}
}

func TestRoute_PolylineEndpoints(t *testing.T) {
	fr := newFileRouter(grid2x2())
	segs := map[[4]int64]*latticeSeg{}
	poly := fr.route("A", "D", "CALLS", segs)
	if len(poly) < 2 {
		t.Fatalf("折线点数=%d，过少", len(poly))
	}
	// 起点/终点 = 符号中心；中心到房间边缘的接入段也属于统一 RoadSegment。
	if math.Abs(poly[0][0]-5) > 0.05 || math.Abs(poly[0][1]-3) > 0.05 {
		t.Fatalf("起点=%v，期望≈(5,3)", poly[0])
	}
	end := poly[len(poly)-1]
	if math.Abs(end[0]-20) > 0.05 || math.Abs(end[1]-13) > 0.05 {
		t.Fatalf("终点=%v，期望≈(20,13)", end)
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
		roadID, ok := f.Properties["roadSegmentId"].(string)
		if !ok || roadID == "" {
			t.Fatalf("bundle 缺 roadSegmentId：%+v", f.Properties)
		}
		if f.ID != roadID {
			t.Fatalf("bundle ID=%v roadSegmentId=%v，不一致", f.ID, roadID)
		}
		if segID, ok := f.Properties["segmentId"].(string); !ok || segID == "" {
			t.Fatalf("bundle 缺 segmentId：%+v", f.Properties)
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
