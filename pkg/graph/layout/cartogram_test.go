package layout

import (
	"context"
	"math"
	"reflect"
	"testing"
)

// TestSquarifyCoversAndTiles 验证 squarified treemap：矩形落在容器内、面积守恒、
// 两两不重叠（节点零重叠的几何前提，D10）。
func TestSquarifyCoversAndTiles(t *testing.T) {
	items := []sqItem{
		{key: "a", area: 100},
		{key: "b", area: 40},
		{key: "c", area: 40},
		{key: "d", area: 10},
		{key: "e", area: 10},
	}
	container := Rect{X: 0, Y: 0, W: 20, H: 10}
	rects := squarify(items, container)
	if len(rects) != len(items) {
		t.Fatalf("rect 数 = %d, want %d", len(rects), len(items))
	}
	containerArea := container.W * container.H
	sum := 0.0
	for i, r := range rects {
		if r.W <= 0 || r.H <= 0 {
			t.Fatalf("item %d 退化矩形 %+v", i, r)
		}
		if r.X < -1e-6 || r.Y < -1e-6 || r.Right() > container.W+1e-6 || r.Bottom() > container.H+1e-6 {
			t.Fatalf("item %d 越界 %+v", i, r)
		}
		sum += r.W * r.H
	}
	if math.Abs(sum-containerArea) > 1e-6 {
		t.Fatalf("面积和 = %v, want %v（守恒）", sum, containerArea)
	}
	for i := 0; i < len(rects); i++ {
		for j := i + 1; j < len(rects); j++ {
			if shrink(rects[i], 1e-6).overlaps(shrink(rects[j], 1e-6)) {
				t.Fatalf("矩形 %d 与 %d 重叠", i, j)
			}
		}
	}
}

func TestQuantizeAreaTier(t *testing.T) {
	cases := map[int]int{0: 1, 2: 1, 3: 2, 6: 2, 7: 3, 15: 3, 16: 4, 40: 4, 41: 5, 999: 5}
	for sym, want := range cases {
		if got := quantizeAreaTier(sym); got != want {
			t.Fatalf("quantizeAreaTier(%d) = %d, want %d", sym, got, want)
		}
	}
}

// TestCartogramDeterministicAndValid 跑真实 Compute 管线，断言确定性 +
// 正确性契约（街区/社区零重叠、干道零穿楼，D10）。
func TestCartogramDeterministicAndValid(t *testing.T) {
	g := syntheticGraph(400, 1200)
	var first *Result
	for i := 0; i < 5; i++ {
		got, err := Compute(context.Background(), g, Options{})
		if err != nil {
			t.Fatalf("Compute run %d: %v", i, err)
		}
		if err := Validate(got, ValidateOptions{}); err != nil {
			t.Fatalf("run %d 违反正确性契约: %v", i, err)
		}
		if i == 0 {
			first = got
			continue
		}
		if !reflect.DeepEqual(first.Blocks, got.Blocks) {
			t.Fatalf("run %d blocks 非确定", i)
		}
		if !reflect.DeepEqual(first.Trunks, got.Trunks) {
			t.Fatalf("run %d trunks 非确定", i)
		}
		if !reflect.DeepEqual(first.Nodes, got.Nodes) {
			t.Fatalf("run %d nodes 非确定", i)
		}
	}
	if len(first.Blocks) == 0 {
		t.Fatal("未产出街区")
	}
	if len(first.Communities) > 1 && len(first.Trunks) == 0 {
		t.Fatal("多社区却未产出干道")
	}
	// 每个街区都应落在其社区地块内。
	commByID := map[string]Community{}
	for _, c := range first.Communities {
		commByID[c.ID] = c
	}
	for _, b := range first.Blocks {
		c := commByID[b.CommunityID]
		if b.Rect.X < c.Bounds.X-1e-6 || b.Rect.Right() > c.Bounds.Right()+1e-6 ||
			b.Rect.Y < c.Bounds.Y-1e-6 || b.Rect.Bottom() > c.Bounds.Bottom()+1e-6 {
			t.Fatalf("街区 %s 越出社区地块 %s: block=%+v bounds=%+v", b.FileID, c.ID, b.Rect, c.Bounds)
		}
	}
}

// TestTrunksProducedForCrossCommunityEdges 用两个明确的强内聚簇 + 弱桥接构造
// 多社区，断言产出共享干道（D5）且干道流量/主导类正确、几何通过零穿楼契约。
func TestTrunksProducedForCrossCommunityEdges(t *testing.T) {
	nodes := []Node{}
	edges := []Edge{}
	// 两个簇，各 3 个包、每包 1 文件 4 函数，簇内稠密连接。
	for cluster := 0; cluster < 2; cluster++ {
		for p := 0; p < 3; p++ {
			pkg := pkgName(cluster, p)
			file := pkg + "/f.go"
			nodes = append(nodes, Node{ID: "file:" + file, Kind: KindFile, PackageID: pkg, FileID: file, FilePath: file})
			for f := 0; f < 4; f++ {
				id := fnID(cluster, p, f)
				nodes = append(nodes, Node{ID: id, Kind: KindFunction, PackageID: pkg, FileID: file, FilePath: file})
			}
		}
	}
	// 簇内全连接（强内聚）。
	for cluster := 0; cluster < 2; cluster++ {
		var ids []string
		for p := 0; p < 3; p++ {
			for f := 0; f < 4; f++ {
				ids = append(ids, fnID(cluster, p, f))
			}
		}
		for i := range ids {
			for j := i + 1; j < len(ids); j++ {
				edges = append(edges, Edge{SourceID: ids[i], TargetID: ids[j], Kind: "CALLS", Weight: 1})
			}
		}
	}
	// 单一弱桥接（跨簇）。
	edges = append(edges, Edge{SourceID: fnID(0, 0, 0), TargetID: fnID(1, 0, 0), Kind: "CALLS", Weight: 1})

	res, err := Compute(context.Background(), Graph{Nodes: nodes, Edges: edges}, Options{})
	if err != nil {
		t.Fatalf("Compute error = %v", err)
	}
	if err := Validate(res, ValidateOptions{}); err != nil {
		t.Fatalf("正确性契约违例: %v", err)
	}
	if len(res.Communities) < 2 {
		t.Fatalf("期望 ≥2 社区，得 %d", len(res.Communities))
	}
	if len(res.Trunks) == 0 {
		t.Fatal("跨簇边未产出干道")
	}
	for _, tr := range res.Trunks {
		if tr.TotalFlow <= 0 {
			t.Fatalf("干道 %s 流量非正", tr.ID)
		}
		if len(tr.Geometry.Points) < 2 {
			t.Fatalf("干道 %s 几何点数不足", tr.ID)
		}
	}
}

// TestBlocksFillPlotSymmetrically 是问题二（z2 放大后社区内大片空地、街区挤在
// 上缘）的回归测试：街区必须在地块内对称填充（slack 余量均匀分摊四周，而非全堆
// 右下），且包/模块锚点不得越出地块上缘（符号锚点减号 bug）。
func TestBlocksFillPlotSymmetrically(t *testing.T) {
	opts := Options{}.withDefaults()

	nodes := map[string]Node{}
	nodeCommunity := map[string]string{}
	const commID = "c0000"
	// 6 个文件、每个 8 个符号；10 个包节点（>8 触发原 j/8 行换算的减号越界）。
	for f := 0; f < 6; f++ {
		file := "pkg/f" + string(rune('0'+f)) + ".go"
		fid := "file:" + file
		nodes[fid] = Node{ID: fid, Kind: KindFile, PackageID: "pkg", FileID: file, FilePath: file}
		nodeCommunity[fid] = commID
		for s := 0; s < 8; s++ {
			sid := fid + ":sym" + string(rune('0'+s))
			nodes[sid] = Node{ID: sid, Kind: KindFunction, PackageID: "pkg", FileID: file, FilePath: file}
			nodeCommunity[sid] = commID
		}
	}
	for p := 0; p < 10; p++ {
		pid := "pkg:p" + string(rune('0'+p))
		nodes[pid] = Node{ID: pid, Kind: KindPackage, PackageID: pid}
		nodeCommunity[pid] = commID
	}
	communities := []Community{{ID: commID}}

	cart := cartogramLayout(nodes, communities, nodeCommunity, nil, opts)
	if len(cart.Communities) != 1 {
		t.Fatalf("社区数 = %d, want 1", len(cart.Communities))
	}
	plot := cart.Communities[0].Bounds

	// 街区 bbox。
	bx0, by0 := math.Inf(1), math.Inf(1)
	bx1, by1 := math.Inf(-1), math.Inf(-1)
	for _, b := range cart.Blocks {
		bx0 = math.Min(bx0, b.Rect.X)
		by0 = math.Min(by0, b.Rect.Y)
		bx1 = math.Max(bx1, b.Rect.Right())
		by1 = math.Max(by1, b.Rect.Bottom())
	}
	leftGap := bx0 - plot.X
	rightGap := plot.Right() - bx1
	topGap := by0 - plot.Y
	bottomGap := plot.Bottom() - by1

	// 对称填充：四周余量近似相等（容差 1 世界单位）。原 bug 下 rightGap-leftGap
	// = bbox.W*(slack-1) 显著 >0（街区堆左上、右下大片空地）。
	if math.Abs(leftGap-rightGap) > 1 {
		t.Fatalf("水平余量不对称: left=%.1f right=%.1f（街区未居中填充）", leftGap, rightGap)
	}
	if math.Abs(topGap-bottomGap) > 1 {
		t.Fatalf("竖直余量不对称: top=%.1f bottom=%.1f（街区堆上缘）", topGap, bottomGap)
	}

	// 包/模块锚点不得越出地块（原 -j/8*SymbolHeight 让 j>=8 的包跑到地块上缘之外）。
	for id, n := range cart.Nodes {
		if n.Level != LevelCommunity {
			continue
		}
		if n.Y < plot.Y-1e-6 || n.Y > plot.Bottom()+1e-6 || n.X < plot.X-1e-6 || n.X > plot.Right()+1e-6 {
			t.Fatalf("包锚点 %s 越出地块: (%.1f,%.1f) plot=%+v", id, n.X, n.Y, plot)
		}
	}

	// 全量正确性契约（含新增 validateBlocksInsidePlots）。
	res := &Result{Nodes: cart.Nodes, Communities: cart.Communities, Blocks: cart.Blocks}
	if err := Validate(res, ValidateOptions{}); err != nil {
		t.Fatalf("正确性契约违例: %v", err)
	}
}

// TestCommunityPackingNearSquare 是问题三（碎小社区排成整齐长条行、城市感弱）的
// 回归测试：1 个大社区 + 大量小社区时，整体包络应近方形，不应被超宽行撑成长条带。
func TestCommunityPackingNearSquare(t *testing.T) {
	opts := Options{}.withDefaults()

	nodes := map[string]Node{}
	nodeCommunity := map[string]string{}
	var communities []Community
	addComm := func(id string, files, symsPerFile int) {
		communities = append(communities, Community{ID: id})
		for f := 0; f < files; f++ {
			file := id + "/f" + string(rune('0'+f%10)) + string(rune('0'+f/10)) + ".go"
			fid := "file:" + file
			nodes[fid] = Node{ID: fid, Kind: KindFile, PackageID: id, FileID: file, FilePath: file}
			nodeCommunity[fid] = id
			for s := 0; s < symsPerFile; s++ {
				sid := fid + ":s" + string(rune('0'+s%10))
				nodes[sid] = Node{ID: sid, Kind: KindFunction, PackageID: id, FileID: file, FilePath: file}
				nodeCommunity[sid] = id
			}
		}
	}
	// 一个巨型大社区（dogfood 里常见的主城区）。
	addComm("cBIG", 200, 20)
	// 50 个碎小社区（各 1 文件 1 符号）。
	for i := 0; i < 50; i++ {
		addComm("cs"+string(rune('a'+i%26))+string(rune('a'+i/26)), 1, 1)
	}

	cart := cartogramLayout(nodes, communities, nodeCommunity, nil, opts)

	x0, y0 := math.Inf(1), math.Inf(1)
	x1, y1 := math.Inf(-1), math.Inf(-1)
	for _, c := range cart.Communities {
		x0 = math.Min(x0, c.Bounds.X)
		y0 = math.Min(y0, c.Bounds.Y)
		x1 = math.Max(x1, c.Bounds.Right())
		y1 = math.Max(y1, c.Bounds.Bottom())
	}
	w, h := x1-x0, y1-y0
	aspect := math.Max(w/h, h/w)
	t.Logf("整体包络 %.0fx%.0f aspect=%.2f", w, h, aspect)
	// 近方形：大区主导分布下长宽比应 ≤1.15（原 *1.3 行宽 + 不计走廊 → ~1.27 长条）。
	if aspect > 1.15 {
		t.Fatalf("整体包络长宽比 %.2f > 1.15（碎小社区排成长条，城市感弱）", aspect)
	}
}

func pkgName(cluster, p int) string {
	return "cluster" + string(rune('A'+cluster)) + "/pkg" + string(rune('0'+p))
}
func fnID(cluster, p, f int) string {
	return "fn:" + string(rune('A'+cluster)) + string(rune('0'+p)) + string(rune('0'+f))
}

// TestValidateCatchesOverlap 确保契约能抓到注入的重叠（fail-closed 反向验证）。
func TestValidateCatchesOverlap(t *testing.T) {
	bad := &Result{
		Blocks: []FileBlock{
			{FileID: "x", CommunityID: "c0", Rect: Rect{X: 0, Y: 0, W: 100, H: 100}},
			{FileID: "y", CommunityID: "c0", Rect: Rect{X: 50, Y: 50, W: 100, H: 100}},
		},
	}
	if err := Validate(bad, ValidateOptions{}); err == nil {
		t.Fatal("注入街区重叠却未被契约抓到")
	}
}

func TestValidateCatchesRoadCrossingBuilding(t *testing.T) {
	bad := &Result{
		Communities: []Community{
			{ID: "a", Bounds: Rect{X: 0, Y: 0, W: 10, H: 10}},
			{ID: "b", Bounds: Rect{X: 100, Y: 0, W: 10, H: 10}},
			{ID: "mid", Bounds: Rect{X: 40, Y: -10, W: 20, H: 30}},
		},
		Trunks: []Trunk{
			{ID: "a|b", CommunityA: "a", CommunityB: "b", Geometry: Polyline{Points: [][2]float64{{5, 5}, {105, 5}}}},
		},
	}
	if err := Validate(bad, ValidateOptions{}); err == nil {
		t.Fatal("干道穿越中间社区地块却未被契约抓到")
	}
}
