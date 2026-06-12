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
