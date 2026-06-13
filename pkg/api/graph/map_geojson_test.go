package graph

import (
	"encoding/json"
	"math"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// fixtureLayoutResult 构造一份最小固化布局：2 个社区、4 个 level2 文件（c0 三文件、
// 主导包 pkg/a 2 vs pkg/b 1；c1 一文件）、1 个 level3 符号 + 1 个 level0 包（均须排除）、
// 1 块固化街区 + 3 块合成、2 条边（社区内 call + 跨社区 structure）。
func fixtureLayoutResult() *layout.Result {
	return &layout.Result{
		Communities: []layout.Community{
			{ID: "c0", Bounds: layout.Rect{X: 0, Y: 0, W: 1000, H: 500}, NodeCount: 5},
			{ID: "c1", Bounds: layout.Rect{X: 2000, Y: 0, W: 1000, H: 1000}, NodeCount: 3},
		},
		Nodes: map[string]layout.PositionedNode{
			"n1": {ID: "n1", FileID: "pkg/a/foo.go", PackageID: "pkg/a", CommunityID: "c0", X: 100, Y: 100, Level: layout.LevelFile},
			"n2": {ID: "n2", FileID: "pkg/a/bar.go", PackageID: "pkg/a", CommunityID: "c0", X: 300, Y: 100, Level: layout.LevelFile},
			"n3": {ID: "n3", FileID: "pkg/b/baz.go", PackageID: "pkg/b", CommunityID: "c0", X: 100, Y: 300, Level: layout.LevelFile},
			"n4": {ID: "n4", FileID: "internal/x/q.go", PackageID: "internal/x", CommunityID: "c1", X: 2400, Y: 400, Level: layout.LevelFile},
			// 须排除：level3 符号（定位在文件点，不是楼）+ level0 包节点。
			"s1": {ID: "s1", FileID: "pkg/a/foo.go", PackageID: "pkg/a", CommunityID: "c0", X: 100, Y: 100, Level: layout.LevelSymbol},
			"p1": {ID: "pkg/a", PackageID: "pkg/a", CommunityID: "c0", X: 500, Y: 250, Level: layout.LevelCommunity},
		},
		Blocks: []layout.FileBlock{
			{FileID: "pkg/a/foo.go", CommunityID: "c0", PackageID: "pkg/a", Rect: layout.Rect{X: 50, Y: 50, W: 200, H: 90}, AreaTier: 3},
		},
		EdgeRoutes: []layout.EdgeRoute{
			{SourceID: "n1", TargetID: "n2", SemanticClass: "call", CrossCommunity: false, Points: [][2]float64{{100, 100}, {300, 100}}, Weight: 2},
			{SourceID: "n1", TargetID: "n4", SemanticClass: "structure", CrossCommunity: true, Points: [][2]float64{{100, 100}, {2400, 400}}, CommunityA: "c0", CommunityB: "c1", Weight: 1},
		},
	}
}

func TestBuildMapGeoJSONContract(t *testing.T) {
	body, err := buildMapGeoJSON(fixtureLayoutResult(), "v-test")
	if err != nil {
		t.Fatalf("buildMapGeoJSON: %v", err)
	}
	var fc geoFeatureCollection
	if err := json.Unmarshal(body, &fc); err != nil {
		t.Fatalf("unmarshal geojson: %v", err)
	}
	if fc.Type != "FeatureCollection" {
		t.Fatalf("type = %q, want FeatureCollection", fc.Type)
	}
	if len(fc.Bbox) != 4 {
		t.Fatalf("bbox len = %d, want 4", len(fc.Bbox))
	}
	for i, v := range fc.Bbox {
		if math.IsNaN(v) || math.IsInf(v, 0) {
			t.Fatalf("bbox[%d] not finite: %v", i, v)
		}
	}
	if !(fc.Bbox[0] < fc.Bbox[2] && fc.Bbox[1] < fc.Bbox[3]) {
		t.Fatalf("bbox not ordered min<max: %v", fc.Bbox)
	}
	// |lat| 应在 targetSpanDeg/2 内（小窗口，Mercator 失真可忽略）。
	if math.Abs(fc.Bbox[1]) > targetSpanDeg/2+1e-6 || math.Abs(fc.Bbox[3]) > targetSpanDeg/2+1e-6 {
		t.Fatalf("lat out of small window: %v", fc.Bbox)
	}

	byKind := map[string]int{}
	var fooBuilding, c0District *geoFeature
	for i := range fc.Features {
		f := &fc.Features[i]
		kind, _ := f.Properties["kind"].(string)
		byKind[kind]++
		if f.ID == "building:pkg/a/foo.go" {
			fooBuilding = f
		}
		if f.ID == "district:c0" {
			c0District = f
		}
		// 每个 feature 都应是 Feature 且带 kind。
		if f.Type != "Feature" || kind == "" {
			t.Fatalf("malformed feature: %+v", f)
		}
	}

	// 区 2、区标签 2、楼 4（排除 level3 符号 + level0 包）、边 2。
	if byKind["district"] != 2 {
		t.Fatalf("districts = %d, want 2", byKind["district"])
	}
	if byKind["districtLabel"] != 2 {
		t.Fatalf("districtLabels = %d, want 2", byKind["districtLabel"])
	}
	if byKind["building"] != 4 {
		t.Fatalf("buildings = %d, want 4 (level3/level0 must be excluded)", byKind["building"])
	}
	if byKind["edge"] != 2 {
		t.Fatalf("edges = %d, want 2", byKind["edge"])
	}

	// 楼标题 = basename；几何为 Polygon。
	if fooBuilding == nil {
		t.Fatal("missing building:pkg/a/foo.go")
	}
	if name, _ := fooBuilding.Properties["name"].(string); name != "foo.go" {
		t.Fatalf("building name = %q, want foo.go", fooBuilding.Properties["name"])
	}
	if fooBuilding.Geometry.Type != "Polygon" {
		t.Fatalf("building geometry = %q, want Polygon", fooBuilding.Geometry.Type)
	}
	if lvl, _ := fooBuilding.Properties["level"].(float64); int(lvl) != int(layout.LevelFile) {
		t.Fatalf("building level = %v, want 2", fooBuilding.Properties["level"])
	}

	// 区主导包 = pkg/a（众数 2 > pkg/b 1）；fileCount = 3。
	if c0District == nil {
		t.Fatal("missing district:c0")
	}
	if label, _ := c0District.Properties["label"].(string); label != "pkg/a" {
		t.Fatalf("district c0 label = %q, want pkg/a (dominant)", c0District.Properties["label"])
	}
	if fcnt, _ := c0District.Properties["fileCount"].(float64); int(fcnt) != 3 {
		t.Fatalf("district c0 fileCount = %v, want 3", c0District.Properties["fileCount"])
	}
	if c0District.Geometry.Type != "Polygon" {
		t.Fatalf("district geometry = %q, want Polygon", c0District.Geometry.Type)
	}
}

func TestComputeProjectionAspectAndCenter(t *testing.T) {
	proj, world, ok := computeProjection(fixtureLayoutResult())
	if !ok {
		t.Fatal("computeProjection ok=false on non-empty layout")
	}
	// 世界 bbox：X[0,3000] Y[0,1000]。
	if world != [4]float64{0, 0, 3000, 1000} {
		t.Fatalf("world bbox = %v, want [0 0 3000 1000]", world)
	}
	// scale = targetSpanDeg / max(W,H) = 20/3000。
	wantScale := targetSpanDeg / 3000.0
	if math.Abs(proj.scale-wantScale) > 1e-12 {
		t.Fatalf("scale = %v, want %v", proj.scale, wantScale)
	}
	// 中心投影到 (0,0)。
	if math.Abs(proj.lng(1500)) > 1e-9 || math.Abs(proj.lat(500)) > 1e-9 {
		t.Fatalf("center not at origin: lng=%v lat=%v", proj.lng(1500), proj.lat(500))
	}
	// Y 翻转：世界 y 增大 → lat 减小。
	if !(proj.lat(0) > proj.lat(1000)) {
		t.Fatalf("Y not flipped: lat(0)=%v lat(1000)=%v", proj.lat(0), proj.lat(1000))
	}
	// 宽高比保持：lng 跨度 / lat 跨度 = W/H。
	lngSpan := proj.lng(3000) - proj.lng(0)
	latSpan := proj.lat(0) - proj.lat(1000)
	if math.Abs(lngSpan/latSpan-3.0) > 1e-6 {
		t.Fatalf("aspect not preserved: lngSpan/latSpan = %v, want 3", lngSpan/latSpan)
	}
}

func TestComputeProjectionEmpty(t *testing.T) {
	_, _, ok := computeProjection(&layout.Result{Nodes: map[string]layout.PositionedNode{}})
	if ok {
		t.Fatal("computeProjection ok=true on empty layout")
	}
}

func TestDominantPackage(t *testing.T) {
	cases := []struct {
		name   string
		counts map[string]int
		want   string
	}{
		{"empty", nil, ""},
		{"single", map[string]int{"pkg/a": 3}, "pkg/a"},
		{"mode", map[string]int{"pkg/a": 1, "pkg/b": 5, "pkg/c": 2}, "pkg/b"},
		{"tie-lexicographic", map[string]int{"pkg/z": 2, "pkg/a": 2}, "pkg/a"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := dominantPackage(tc.counts); got != tc.want {
				t.Fatalf("dominantPackage(%v) = %q, want %q", tc.counts, got, tc.want)
			}
		})
	}
}
