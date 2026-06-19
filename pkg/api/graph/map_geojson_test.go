package graph

import (
	"encoding/json"
	"fmt"
	"math"
	"regexp"
	"sort"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
	csneo4j "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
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
		// EdgeRoute.SourceID/TargetID = 文件键（与 buildEdgeRoutes 一致，非节点 ID）。
		EdgeRoutes: []layout.EdgeRoute{
			{SourceID: "pkg/a/foo.go", TargetID: "pkg/a/bar.go", SemanticClass: "call", CrossCommunity: false, Points: [][2]float64{{100, 100}, {300, 100}}, Weight: 2},
			{SourceID: "pkg/a/foo.go", TargetID: "internal/x/q.go", SemanticClass: "structure", CrossCommunity: true, Points: [][2]float64{{100, 100}, {2400, 400}}, CommunityA: "c0", CommunityB: "c1", Weight: 1},
		},
	}
}

// TestComputeTerritories 验证平滑有机色块：每社区出环、环已平滑（点数足够）、确定性。
func TestComputeTerritories(t *testing.T) {
	res := fixtureLayoutResult()
	blockByFile := map[string]layout.FileBlock{}
	for _, b := range res.Blocks {
		blockByFile[b.FileID] = b
	}
	pkgOfFile := map[string]string{}
	for _, n := range res.Nodes {
		if n.Level == layout.LevelFile && n.FileID != "" {
			pkgOfFile[n.FileID] = n.PackageID
		}
	}
	br := arrangeBuildings(res, blockByFile, pkgOfFile)
	terr := computeTerritories(br, pkgOfFile) // 两级：包(国) + 文件(省)
	if len(terr.pkg) == 0 {
		t.Fatal("无包级 territory 产出")
	}
	if len(terr.file) == 0 {
		t.Fatal("无文件级 territory（省）产出")
	}
	// 每包/每文件都应出环，且经 Chaikin 平滑（点数较多，非 4 点矩形）。
	for c, rings := range terr.pkg {
		if len(rings) == 0 {
			t.Fatalf("包 %s 无环", c)
		}
		for _, r := range rings {
			if len(r) < 8 {
				t.Fatalf("包 %s 环点数 %d 过少（应已平滑）", c, len(r))
			}
		}
	}
	// 文件 territory 应嵌在包内：4 个文件都应有省级色块。
	for _, f := range []string{"pkg/a/foo.go", "pkg/a/bar.go", "pkg/b/baz.go", "internal/x/q.go"} {
		if len(terr.file[f]) == 0 {
			t.Fatalf("文件 %s 无省级色块", f)
		}
	}
	// 确定性。
	terr2 := computeTerritories(br, pkgOfFile)
	if len(terr.pkg) != len(terr2.pkg) || len(terr.file) != len(terr2.file) {
		t.Fatalf("territory 不确定：pkg %d/%d file %d/%d", len(terr.pkg), len(terr2.pkg), len(terr.file), len(terr2.file))
	}
}

func TestBuildMapGeoJSONContract(t *testing.T) {
	projectMeta := CardsUaProjectMeta{
		Name:          "Code Scalpel",
		Languages:     []string{"go"},
		Frameworks:    []string{},
		Description:   "semantic map",
		AnalyzedAt:    "2026-06-19T12:00:00Z",
		GitCommitHash: "abc123",
	}
	body, err := buildMapGeoJSON(fixtureLayoutResult(), "v-test", nil, nil, nil, &projectMeta)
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
	project, ok := fc.Properties["project"].(map[string]any)
	if !ok {
		t.Fatalf("properties.project missing or malformed: %#v", fc.Properties["project"])
	}
	if got, _ := project["name"].(string); got != "Code Scalpel" {
		t.Fatalf("project.name = %q, want Code Scalpel", got)
	}
	if got, _ := project["description"].(string); got != "semantic map" {
		t.Fatalf("project.description = %q, want semantic map", got)
	}
	if got, _ := project["analyzedAt"].(string); got != "2026-06-19T12:00:00Z" {
		t.Fatalf("project.analyzedAt = %q", got)
	}
	if got, _ := project["gitCommitHash"].(string); got != "abc123" {
		t.Fatalf("project.gitCommitHash = %q", got)
	}
	languages, ok := project["languages"].([]any)
	if !ok || len(languages) != 1 || languages[0] != "go" {
		t.Fatalf("project.languages = %#v, want [go]", project["languages"])
	}

	byKind := map[string]int{}
	byRoadClass := map[string]int{}
	districtPkgs := map[string]bool{} // district 现在按"岛"，按 packageId 去重
	var fooBuilding, c0District *geoFeature
	for i := range fc.Features {
		f := &fc.Features[i]
		kind, _ := f.Properties["kind"].(string)
		byKind[kind]++
		if kind == "edge" {
			rc, _ := f.Properties["roadClass"].(string)
			byRoadClass[rc]++
		}
		if kind == "district" {
			if p, _ := f.Properties["packageId"].(string); p != "" {
				districtPkgs[p] = true
			}
		}
		if f.ID == "building:pkg/a/foo.go" {
			fooBuilding = f
		}
		if kind == "district" && c0District == nil {
			if p, _ := f.Properties["packageId"].(string); p == "pkg/a" {
				c0District = f
			}
		}
		// 每个 feature 都应是 Feature 且带 kind。
		if f.Type != "Feature" || kind == "" {
			t.Fatalf("malformed feature: %+v", f)
		}
	}

	// 包模式 territory（district 按岛）：覆盖 3 个包（pkg/a, pkg/b, internal/x）、楼 4（排除 level3/level0）。
	if len(districtPkgs) != 3 {
		t.Fatalf("district 覆盖包数 = %d, want 3 (%v)", len(districtPkgs), districtPkgs)
	}
	if byKind["district"] < 3 || byKind["districtLabel"] != byKind["district"] {
		t.Fatalf("district=%d districtLabel=%d，want district>=3 且每岛一标签", byKind["district"], byKind["districtLabel"])
	}
	if byKind["building"] != 4 {
		t.Fatalf("buildings = %d, want 4 (level3/level0 must be excluded)", byKind["building"])
	}
	// 路网（M3）：2 条 M1 边 → 1 干道（c0|c1 聚合）+ 1 街道（n1→n4 跨区）+ 1 小路（n1→n2 区内）。
	if byRoadClass["highway"] != 1 || byRoadClass["street"] != 1 || byRoadClass["local"] != 1 {
		t.Fatalf("roadClass breakdown = %v, want highway:1 street:1 local:1", byRoadClass)
	}

	// 楼标题 = basename；几何为 Polygon。
	if fooBuilding == nil {
		t.Fatal("missing building:pkg/a/foo.go")
	}
	if name, _ := fooBuilding.Properties["name"].(string); name != "foo.go" {
		t.Fatalf("building name = %q, want foo.go", fooBuilding.Properties["name"])
	}
	// 文件子色块（省）= MultiPolygon（缺则回退 Polygon 矩形）。
	if fooBuilding.Geometry.Type != "MultiPolygon" && fooBuilding.Geometry.Type != "Polygon" {
		t.Fatalf("building geometry = %q, want MultiPolygon or Polygon", fooBuilding.Geometry.Type)
	}
	if lvl, _ := fooBuilding.Properties["level"].(float64); int(lvl) != int(layout.LevelFile) {
		t.Fatalf("building level = %v, want 2", fooBuilding.Properties["level"])
	}

	// 包 pkg/a 的区（territory 按包）：label = 短包名 pkg/a（2 段不截）；fileCount = 2（foo + bar）。
	if c0District == nil {
		t.Fatal("missing district:pkg/a")
	}
	if label, _ := c0District.Properties["label"].(string); label != "pkg/a" {
		t.Fatalf("district pkg/a label = %q, want pkg/a", c0District.Properties["label"])
	}
	if fcnt, _ := c0District.Properties["fileCount"].(float64); int(fcnt) != 2 {
		t.Fatalf("district pkg/a fileCount = %v, want 2 (foo.go + bar.go)", c0District.Properties["fileCount"])
	}
	// 包 territory 带 islandCount / spread（内聚性信号）。
	if _, ok := c0District.Properties["islandCount"]; !ok {
		t.Fatal("district 缺 islandCount（包岛数）")
	}
	if _, ok := c0District.Properties["spread"]; !ok {
		t.Fatal("district 缺 spread（分散度）")
	}
	// 区几何 = 平滑有机色块 MultiPolygon（territory；缺建筑才回退 Polygon）。
	if c0District.Geometry.Type != "MultiPolygon" && c0District.Geometry.Type != "Polygon" {
		t.Fatalf("district geometry = %q, want MultiPolygon or Polygon", c0District.Geometry.Type)
	}
}

func TestBuildMapProjectMetaUsesProjectAndLatestAnalysis(t *testing.T) {
	completedAt := time.Date(2026, 6, 19, 12, 10, 30, 0, time.UTC)
	project := &models.Project{
		ID:          uuid.New(),
		Name:        "Graph Cards",
		Description: "UA style map",
		Language:    "Go",
		UpdatedAt:   completedAt.Add(-time.Hour),
	}
	meta := buildMapProjectMeta(project, mapProjectAnalysisMeta{
		Language:    "go",
		CommitHash:  "deadbeef",
		CompletedAt: &completedAt,
	}, "layout-v1")

	if meta.Name != "Graph Cards" {
		t.Fatalf("Name = %q", meta.Name)
	}
	if meta.Description != "UA style map" {
		t.Fatalf("Description = %q", meta.Description)
	}
	if len(meta.Languages) != 1 || meta.Languages[0] != "go" {
		t.Fatalf("Languages = %#v, want [go]", meta.Languages)
	}
	if meta.AnalyzedAt != completedAt.Format(time.RFC3339Nano) {
		t.Fatalf("AnalyzedAt = %q", meta.AnalyzedAt)
	}
	if meta.GitCommitHash != "deadbeef" {
		t.Fatalf("GitCommitHash = %q", meta.GitCommitHash)
	}
}

func TestMapGeoCacheVersionIncludesProjectAndAnalysisMeta(t *testing.T) {
	baseTime := time.Date(2026, 6, 19, 12, 0, 0, 0, time.UTC)
	project := &models.Project{UpdatedAt: baseTime}
	analysis := mapProjectAnalysisMeta{
		Language:    "go",
		CommitHash:  "a",
		CompletedAt: ptrTime(baseTime.Add(time.Minute)),
	}
	base := mapGeoCacheVersion("layout-v1", project, analysis)
	if base == mapGeoCacheVersion("layout-v1", &models.Project{UpdatedAt: baseTime.Add(time.Second)}, analysis) {
		t.Fatal("cache version did not change with project updated_at")
	}
	analysis.CommitHash = "b"
	if base == mapGeoCacheVersion("layout-v1", project, analysis) {
		t.Fatal("cache version did not change with analysis commit hash")
	}
}

func ptrTime(value time.Time) *time.Time {
	return &value
}

// TestBuildRoadNetwork 验证路网派生：干道聚合（同区对累加流量）、街道三段式复用干道走廊
// （bundling）、社区内走小路、确定性。
func TestBuildRoadNetwork(t *testing.T) {
	res := fixtureLayoutResult()
	// 再加一条 c1→c0 反向跨边（同区对 c0|c1），验证干道聚合 weight 累加 + 街道复用走廊。
	res.EdgeRoutes = append(res.EdgeRoutes, layout.EdgeRoute{
		SourceID: "internal/x/q.go", TargetID: "pkg/a/bar.go", SemanticClass: "call", CrossCommunity: true,
		Points: [][2]float64{{2400, 400}, {300, 100}}, CommunityA: "c0", CommunityB: "c1", Weight: 3,
	})
	proj, _, _ := computeProjection(res)

	// 空 FileRegion → 端点取 e.Points（保持本测试对社区级走廊/bundling 的断言口径）。
	regions := map[string]FileRegion{}
	rc := buildRouteCtx(res, regions)
	feats, counts := buildRoadNetwork(res, proj, regions, rc)
	// 确定性：同输入两次产物完全一致。
	feats2, _ := buildRoadNetwork(res, proj, regions, rc)
	if b1, _ := json.Marshal(feats); string(b1) != mustJSON(t, feats2) {
		t.Fatal("buildRoadNetwork not deterministic")
	}

	// 1 干道（c0|c1）+ 2 街道（n1→n4, n4→n2）+ 1 小路（n1→n2）。
	if counts.highway != 1 || counts.street != 2 || counts.local != 1 {
		t.Fatalf("counts = %+v, want highway:1 street:2 local:1", counts)
	}

	var highway, street *geoFeature
	for i := range feats {
		f := &feats[i]
		switch {
		case f.ID == "highway:c0|c1":
			highway = f
		case f.ID == "street:pkg/a/foo.go|internal/x/q.go|structure":
			street = f
		}
	}
	if highway == nil || street == nil {
		t.Fatalf("missing highway/street feature; ids present in %d feats", len(feats))
	}

	// 干道流量 = 跨边 weight 累加：n1→n4(1) + n4→n2(3) = 4。
	if w, _ := highway.Properties["weight"].(float64); int(w) != 4 {
		// feats 未经 JSON round-trip，weight 仍是 int。
		if wi, _ := highway.Properties["weight"].(int); wi != 4 {
			t.Fatalf("highway weight = %v, want 4", highway.Properties["weight"])
		}
	}
	if tier, _ := highway.Properties["widthTier"].(int); tier != weightTier(4) {
		t.Fatalf("highway widthTier = %v, want %d", highway.Properties["widthTier"], weightTier(4))
	}

	// bundling：街道 n1→n4 是 [src, gate(c0,c1), gate(c1,c0), dst] 四点，
	// 中段 [1],[2] 必须与干道两端点重合（共用走廊）。
	hw := highway.Geometry.Coordinates.([][]float64)
	st := street.Geometry.Coordinates.([][]float64)
	if len(hw) != 2 || len(st) != 4 {
		t.Fatalf("highway pts=%d (want 2), street pts=%d (want 4)", len(hw), len(st))
	}
	if !samePt(st[1], hw[0]) || !samePt(st[2], hw[1]) {
		t.Fatalf("street middle segment not overlaying highway: street[1,2]=%v,%v highway=%v,%v",
			st[1], st[2], hw[0], hw[1])
	}
}

// TestBackboneGabrielCorridor 验证 Gabriel 骨架走廊路由（M3-B 核心）：三个共线区 A-B-C，
// A、C 远端不直连（B 落在 AC 直径圆内 → 平面性），A→C 流量须经 B 走廊路由（街道点数体现绕行），
// 干道落在骨架边 A-B / B-C 上（不犁过——本例 B 就在中间，但点数证明路径经 B）。
func TestBackboneGabrielCorridor(t *testing.T) {
	res := &layout.Result{
		Communities: []layout.Community{
			{ID: "cA", Bounds: layout.Rect{X: 0, Y: 0, W: 200, H: 200}},
			{ID: "cB", Bounds: layout.Rect{X: 900, Y: 0, W: 200, H: 200}},
			{ID: "cC", Bounds: layout.Rect{X: 1800, Y: 0, W: 200, H: 200}},
		},
		Nodes: map[string]layout.PositionedNode{
			"fa": {ID: "fa", FileID: "a.go", CommunityID: "cA", Level: layout.LevelFile, X: 100, Y: 100},
			"fc": {ID: "fc", FileID: "c.go", CommunityID: "cC", Level: layout.LevelFile, X: 1900, Y: 100},
		},
		EdgeRoutes: []layout.EdgeRoute{
			{SourceID: "a.go", TargetID: "c.go", SemanticClass: "call", CrossCommunity: true,
				Points: [][2]float64{{100, 100}, {1900, 100}}, CommunityA: "cA", CommunityB: "cC", Weight: 5},
		},
	}
	bb := buildBackbone(res)
	if len(bb.ids) != 3 {
		t.Fatalf("backbone ids = %v, want 3", bb.ids)
	}
	adjHas := func(a, b int) bool {
		for _, x := range bb.adj[a] {
			if x == b {
				return true
			}
		}
		return false
	}
	// 平面性：A-B、B-C 连，A-C 不直连（Gabriel 排除）。
	if !adjHas(0, 1) || !adjHas(1, 2) {
		t.Fatalf("expected A-B and B-C edges; adj=%v", bb.adj)
	}
	if adjHas(0, 2) {
		t.Fatalf("A-C must NOT be a direct Gabriel edge (B inside diameter circle); adj=%v", bb.adj)
	}

	regions := map[string]FileRegion{}
	feats, counts := buildRoadNetwork(res, projection{cx: 0, cy: 0, scale: 1}, regions, buildRouteCtx(res, regions))
	// 干道 = 骨架边 A-B + B-C（A→C 流量途经两段，各承载 5）。
	if counts.highway != 2 || counts.street != 1 || counts.local != 0 {
		t.Fatalf("counts = %+v, want highway:2 street:1 local:0", counts)
	}
	var st *geoFeature
	for i := range feats {
		if rc, _ := feats[i].Properties["roadClass"].(string); rc == "street" {
			st = &feats[i]
		}
	}
	if st == nil {
		t.Fatal("missing street feature")
	}
	// 走廊路由：A→C 街道 = [src, gate(A→B),gate(B→A), gate(B→C),gate(C→B), dst] = 6 点（绕经 B）。
	stc := st.Geometry.Coordinates.([][]float64)
	if len(stc) != 6 {
		t.Fatalf("street pts = %d, want 6 (corridor routed via B, not direct 4)", len(stc))
	}
}

// TestIntraPackageBackboneRouting 验证 B1 包内递归走廊：同一社区内 a.go—c.go 远端边，
// 经文件骨架绕 b.go 走廊路由（local 折线 >2 点），而非直来直往。
func TestIntraPackageBackboneRouting(t *testing.T) {
	res := &layout.Result{
		Communities: []layout.Community{{ID: "c0", Bounds: layout.Rect{X: 0, Y: 0, W: 3000, H: 400}}},
		Nodes: map[string]layout.PositionedNode{
			"fa": {ID: "fa", FileID: "a.go", CommunityID: "c0", Level: layout.LevelFile, X: 200, Y: 200},
			"fb": {ID: "fb", FileID: "b.go", CommunityID: "c0", Level: layout.LevelFile, X: 1500, Y: 200},
			"fc": {ID: "fc", FileID: "c.go", CommunityID: "c0", Level: layout.LevelFile, X: 2800, Y: 200},
		},
		Blocks: []layout.FileBlock{
			{FileID: "a.go", CommunityID: "c0", Rect: layout.Rect{X: 150, Y: 150, W: 100, H: 100}},
			{FileID: "b.go", CommunityID: "c0", Rect: layout.Rect{X: 1450, Y: 150, W: 100, H: 100}},
			{FileID: "c.go", CommunityID: "c0", Rect: layout.Rect{X: 2750, Y: 150, W: 100, H: 100}},
		},
		EdgeRoutes: []layout.EdgeRoute{
			{SourceID: "a.go", TargetID: "c.go", SemanticClass: "call", CrossCommunity: false,
				Points: [][2]float64{{200, 200}, {2800, 200}}, Weight: 1},
		},
	}
	// 用固化 block rect（共线）建文件骨架，验走廊路由。
	brects := map[string]layout.Rect{}
	for _, b := range res.Blocks {
		brects[b.FileID] = b.Rect
	}
	regions := buildFileRegions(brects, nil)
	feats, counts := buildRoadNetwork(res, projection{cx: 0, cy: 0, scale: 1}, regions, buildRouteCtx(res, regions))
	if counts.local != 1 || counts.highway != 0 || counts.street != 0 {
		t.Fatalf("counts = %+v, want local:1 highway:0 street:0", counts)
	}
	var lc *geoFeature
	for i := range feats {
		if rc, _ := feats[i].Properties["roadClass"].(string); rc == "local" {
			lc = &feats[i]
		}
	}
	if lc == nil {
		t.Fatal("missing local feature")
	}
	pts := lc.Geometry.Coordinates.([][]float64)
	if len(pts) <= 2 {
		t.Fatalf("local pts = %d, want >2 (intra-package corridor via b.go, not straight)", len(pts))
	}
}

// TestSquarifyTreemap 验证楼排布 treemap：全部放置、不越界、两两不重叠（含街道留白）、
// 面积大致∝权（大权块面积 > 小权块）。
func TestSquarifyTreemap(t *testing.T) {
	bounds := layout.Rect{X: 100, Y: 200, W: 1000, H: 700}
	items := []treeItem{
		{"big", 80}, {"mid1", 15}, {"mid2", 15}, {"s1", 2}, {"s2", 2}, {"s3", 2}, {"s4", 6},
	}
	pad := 20.0
	rects := squarifyTreemap(items, bounds, pad)
	if len(rects) != len(items) {
		t.Fatalf("placed %d, want %d", len(rects), len(items))
	}
	// 不越界（含 pad 内缩，必在 bounds 内）。
	for id, r := range rects {
		if r.X < bounds.X-1e-6 || r.Y < bounds.Y-1e-6 || r.Right() > bounds.Right()+1e-6 || r.Bottom() > bounds.Bottom()+1e-6 {
			t.Fatalf("%s out of bounds: %+v not in %+v", id, r, bounds)
		}
		if r.W <= 0 || r.H <= 0 {
			t.Fatalf("%s degenerate: %+v", id, r)
		}
	}
	// 两两不重叠（pad 已留街道）。
	ids := make([]string, 0, len(rects))
	for id := range rects {
		ids = append(ids, id)
	}
	for a := 0; a < len(ids); a++ {
		for b := a + 1; b < len(ids); b++ {
			ra, rb := rects[ids[a]], rects[ids[b]]
			if ra.X < rb.Right() && rb.X < ra.Right() && ra.Y < rb.Bottom() && rb.Y < ra.Bottom() {
				t.Fatalf("overlap: %s %+v vs %s %+v", ids[a], ra, ids[b], rb)
			}
		}
	}
	// 面积∝权：big(80) 面积 > mid1(15) > s1(2)。
	area := func(id string) float64 { return rects[id].W * rects[id].H }
	if !(area("big") > area("mid1") && area("mid1") > area("s1")) {
		t.Fatalf("area not ∝ weight: big=%.0f mid1=%.0f s1=%.0f", area("big"), area("mid1"), area("s1"))
	}
}

// TestBuildRooms 验证 z3 楼内房间（A1 + 关系）：每符号一房间、落楼内、调用边按流向分层
// （A→B→C 自上而下）、楼内调用边画出。
func TestBuildRooms(t *testing.T) {
	buildingRects := map[string]layout.Rect{"f.go": {X: 1000, Y: 2000, W: 400, H: 300}}
	syms := map[string][]csneo4j.ProjectSymbol{
		"f.go": {
			{ID: "fn:A", File: "f.go", Kind: "Function", Name: "A", StartLine: 1, EndLine: 30},
			{ID: "fn:B", File: "f.go", Kind: "Method", Name: "B", StartLine: 31, EndLine: 50},
			{ID: "fn:C", File: "f.go", Kind: "Function", Name: "C", StartLine: 51, EndLine: 70},
		},
	}
	// A→B→C 三层调用链（CALLS），外加 C IMPLEMENTS 一个同文件接口的关系边（多类关系邻域）。
	relEdges := []csneo4j.RelEdge{
		{SrcID: "fn:A", DstID: "fn:B", RelType: "CALLS"},
		{SrcID: "fn:B", DstID: "fn:C", RelType: "CALLS"},
	}
	rc := &routeCtx{commBB: newBackbone(nil, nil, nil), fileBB: map[string]*backbone{}, commByFile: map[string]string{}}
	regions := buildFileRegions(buildingRects, nil)
	feats, count := buildRooms(regions, syms, relEdges, nil, projection{cx: 0, cy: 0, scale: 1}, rc)
	if count != 3 {
		t.Fatalf("symbols = %d, want 3", count)
	}
	symbols := map[string]*geoFeature{}
	bundleIDs := map[string]bool{}
	relEdgeSegments := [][]string{}
	callEdgeN := 0
	bundleN := 0
	for i := range feats {
		f := &feats[i]
		switch f.Properties["kind"] {
		case "symbol":
			// 符号 = 圆圈+字母徽章点（色块仅到文件层级）。
			if f.Geometry.Type != "Point" {
				t.Fatalf("symbol geometry = %q, want Point", f.Geometry.Type)
			}
			symbols[f.Properties["name"].(string)] = f
		case "relEdge":
			if f.Properties["relType"] == "CALLS" {
				callEdgeN++
			}
			segments, ok := f.Properties["segmentIds"].([]string)
			if !ok || len(segments) == 0 {
				t.Fatalf("relEdge 缺 segmentIds：%+v", f.Properties)
			}
			if f.Properties["pathId"] == "" {
				t.Fatalf("relEdge 缺 pathId：%+v", f.Properties)
			}
			relEdgeSegments = append(relEdgeSegments, segments)
		case "bundle":
			// 楼内边捆绑段（map_router.go）：scope=intra，每段带 flow/domRel。
			if f.Properties["scope"] != "intra" {
				t.Fatalf("bundle scope = %v, want intra", f.Properties["scope"])
			}
			if f.Geometry.Type != "LineString" {
				t.Fatalf("bundle geometry = %q, want LineString", f.Geometry.Type)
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
			bundleIDs[roadID] = true
			bundleN++
		default:
			t.Fatalf("unexpected feature kind %v", f.Properties["kind"])
		}
	}
	for _, segments := range relEdgeSegments {
		for _, id := range segments {
			if !bundleIDs[id] {
				t.Fatalf("relEdge segmentId %q 不存在于 bundle roadSegmentId 集合", id)
			}
		}
	}
	// A→B→C 两条调用边经街道网格路由必产出捆绑段。
	if bundleN == 0 {
		t.Fatalf("bundle segments = 0, want > 0 (intra edges should route through street grid)")
	}
	// 符号徽章点都落楼内（投影 scale=1：lng=x∈[1000,1400]，lat=-y∈[-2300,-2000]）。
	for _, n := range []string{"A", "B", "C"} {
		if symbols[n] == nil {
			t.Fatalf("missing symbol %s", n)
		}
		c := symbols[n].Geometry.Coordinates.([]float64)
		if c[0] < 1000-1e-6 || c[0] > 1400+1e-6 || c[1] < -2300-1e-6 || c[1] > -2000+1e-6 {
			t.Fatalf("symbol %s out of building: %v", n, c)
		}
		if _, ok := symbols[n].Properties["boundaryClearanceWorld"].(float64); !ok {
			t.Fatalf("symbol %s 缺 boundaryClearanceWorld：%+v", n, symbols[n].Properties)
		}
		if z, ok := symbols[n].Properties["minSymbolZoom"].(float64); !ok || z < symbolSafetyReferenceZoom || z > symbolSafetyMaxZoom {
			t.Fatalf("symbol %s minSymbolZoom=%v，期望在 [%.0f, %.0f]", n, symbols[n].Properties["minSymbolZoom"], symbolSafetyReferenceZoom, symbolSafetyMaxZoom)
		}
		if z, ok := symbols[n].Properties["revealZoom"].(float64); !ok || z < symbolSafetyReferenceZoom || z > symbolSafetyMaxZoom {
			t.Fatalf("symbol %s revealZoom=%v，期望在 [%.0f, %.0f]", n, symbols[n].Properties["revealZoom"], symbolSafetyReferenceZoom, symbolSafetyMaxZoom)
		}
		if rank, ok := symbols[n].Properties["visibilityRank"].(int); !ok || rank <= 0 {
			t.Fatalf("symbol %s visibilityRank=%v，期望正整数", n, symbols[n].Properties["visibilityRank"])
		}
	}
	// 两条楼内调用边都画出。
	if callEdgeN != 2 {
		t.Fatalf("callEdges = %d, want 2", callEdgeN)
	}
}

func TestBuildRooms_RelEdgeEndsAtContainerSymbolAnchor(t *testing.T) {
	buildingRects := map[string]layout.Rect{
		"analyzer.go": {X: 1000, Y: 2000, W: 260, H: 220},
		"result.go":   {X: 1400, Y: 2000, W: 260, H: 220},
	}
	syms := map[string][]csneo4j.ProjectSymbol{
		"analyzer.go": {
			{ID: "method:Analyze", File: "analyzer.go", Kind: "Method", Name: "Analyze", StartLine: 1, EndLine: 80},
		},
		"result.go": {
			{ID: "struct:AnalysisResult", File: "result.go", Kind: "Struct", Name: "AnalysisResult", StartLine: 1, EndLine: 30},
			{ID: "field:AnalysisResult.Value", File: "result.go", Kind: "Field", Name: "Value", StartLine: 5, EndLine: 5},
			{ID: "field:AnalysisResult.Error", File: "result.go", Kind: "Field", Name: "Error", StartLine: 6, EndLine: 6},
		},
	}
	membership := map[string]string{
		"field:AnalysisResult.Value": "struct:AnalysisResult",
		"field:AnalysisResult.Error": "struct:AnalysisResult",
	}
	relEdges := []csneo4j.RelEdge{
		{SrcID: "method:Analyze", DstID: "struct:AnalysisResult", RelType: "RETURNS"},
	}
	rc := &routeCtx{commBB: newBackbone(nil, nil, nil), fileBB: map[string]*backbone{}, commByFile: map[string]string{}}
	regions := buildFileRegions(buildingRects, nil)
	feats, _ := buildRooms(regions, syms, relEdges, membership, projection{cx: 0, cy: 0, scale: 1}, rc)

	var targetSymbol *geoFeature
	var relEdge *geoFeature
	bundles := map[string]*geoFeature{}
	for i := range feats {
		f := &feats[i]
		switch f.Properties["kind"] {
		case "symbol":
			if f.Properties["symbolId"] == "struct:AnalysisResult" {
				targetSymbol = f
			}
		case "relEdge":
			if f.Properties["target"] == "struct:AnalysisResult" {
				relEdge = f
			}
		case "bundle":
			if id, _ := f.Properties["roadSegmentId"].(string); id != "" {
				bundles[id] = f
			}
		}
	}
	if targetSymbol == nil {
		t.Fatal("missing container target symbol")
	}
	if relEdge == nil {
		t.Fatal("missing RETURNS relEdge")
	}
	targetPoint := targetSymbol.Geometry.Coordinates.([]float64)
	line := relEdge.Geometry.Coordinates.([][]float64)
	if len(line) < 2 {
		t.Fatalf("relEdge line too short: %v", line)
	}
	last := line[len(line)-1]
	if math.Hypot(last[0]-targetPoint[0], last[1]-targetPoint[1]) > 1e-6 {
		t.Fatalf("relEdge does not end at visible container symbol: end=%v target=%v", last, targetPoint)
	}
	segments, ok := relEdge.Properties["segmentIds"].([]string)
	if !ok || len(segments) == 0 {
		t.Fatalf("relEdge 缺 segmentIds：%+v", relEdge.Properties)
	}
	touched := false
	for _, id := range segments {
		b := bundles[id]
		if b == nil {
			t.Fatalf("relEdge segmentId %q 不存在于 bundle roadSegmentId 集合", id)
		}
		coords := b.Geometry.Coordinates.([][]float64)
		for _, p := range coords {
			if math.Hypot(p[0]-targetPoint[0], p[1]-targetPoint[1]) <= routerCoordEps*2 {
				touched = true
			}
		}
	}
	if !touched {
		t.Fatalf("bundle RoadSegment 未接到可见容器 symbol：target=%v", targetPoint)
	}
}

// TestTopDir 验证顶层目录提取（配色"大区"键）。
func TestTopDir(t *testing.T) {
	cases := map[string]string{
		"pkg/api/graph": "pkg",
		"pkg":           "pkg",
		"cmd/server":    "cmd",
		"/internal/x/":  "internal",
		"":              "(root)",
		".":             "(root)",
		"(root)":        "(root)",
	}
	for in, want := range cases {
		if got := topDir(in); got != want {
			t.Errorf("topDir(%q) = %q, want %q", in, got, want)
		}
	}
}

// TestPkgColors 验证包配色：每包一个合法 #rrggbb、确定性、同顶层目录同基色相（族内聚拢）。
func TestPkgColors(t *testing.T) {
	pkgs := []string{
		"pkg/api/graph", "pkg/api/draw", "pkg/analyzer", "pkg/graph/neo4j",
		"cmd/server", "cmd/worker", "internal/models", "(root)",
	}
	c1 := pkgColors(pkgs)
	if len(c1) != len(pkgs) {
		t.Fatalf("pkgColors 覆盖 %d 包, want %d", len(c1), len(pkgs))
	}
	hex := regexp.MustCompile(`^#[0-9a-f]{6}$`)
	for p, c := range c1 {
		if !hex.MatchString(c) {
			t.Errorf("包 %q 色 %q 非合法 #rrggbb", p, c)
		}
	}
	// 确定性：同输入两次完全一致（顺序无关，pkgColors 内部排序）。
	c2 := pkgColors(append([]string(nil), pkgs...))
	for p, c := range c1 {
		if c2[p] != c {
			t.Fatalf("pkgColors 不确定：%q = %q vs %q", p, c, c2[p])
		}
	}
	// 同顶层目录 → 同族（色相相近）：pkg/* 四包的色相极差应 <= band（族内带宽），不跨到别的大区。
	pkgHues := []float64{}
	for _, p := range []string{"pkg/api/graph", "pkg/api/draw", "pkg/analyzer", "pkg/graph/neo4j"} {
		pkgHues = append(pkgHues, hexHue(t, c1[p]))
	}
	if spread := hueSpread(pkgHues); spread > 60 {
		t.Errorf("pkg/* 族内色相极差 %.0f° 过大（应同族聚拢，band≈42）", spread)
	}
}

// hexHue 从 #rrggbb 反推 HSL 色相（度），供测试断言同族聚拢。
func hexHue(t *testing.T, hexc string) float64 {
	t.Helper()
	var r, g, b int
	if _, err := fmt.Sscanf(hexc, "#%02x%02x%02x", &r, &g, &b); err != nil {
		t.Fatalf("解析色 %q: %v", hexc, err)
	}
	rf, gf, bf := float64(r)/255, float64(g)/255, float64(b)/255
	mx := math.Max(rf, math.Max(gf, bf))
	mn := math.Min(rf, math.Min(gf, bf))
	d := mx - mn
	if d == 0 {
		return 0
	}
	var h float64
	switch mx {
	case rf:
		h = math.Mod((gf-bf)/d, 6)
	case gf:
		h = (bf-rf)/d + 2
	default:
		h = (rf-gf)/d + 4
	}
	h *= 60
	if h < 0 {
		h += 360
	}
	return h
}

// hueSpread 求一组色相的极差（度，考虑环绕，取最小弧跨度）。
func hueSpread(hues []float64) float64 {
	if len(hues) < 2 {
		return 0
	}
	sorted := append([]float64(nil), hues...)
	sort.Float64s(sorted)
	maxGap, gapAt := 0.0, 0
	for i := range sorted {
		next := sorted[(i+1)%len(sorted)]
		gap := next - sorted[i]
		if i == len(sorted)-1 {
			gap = next + 360 - sorted[i]
		}
		if gap > maxGap {
			maxGap, gapAt = gap, i
		}
	}
	_ = gapAt
	return 360 - maxGap
}

// TestArrangeSymbols 验证文件内符号布局：容器聚合（方法落所属类内）、容器作为可见 seed、
// 按 Kind 分组、面积轻量随 LOC、确定性。
func TestArrangeSymbols(t *testing.T) {
	syms := []csneo4j.ProjectSymbol{
		{ID: "Svc", Kind: "Struct", Name: "Svc", StartLine: 1, EndLine: 4},
		{ID: "m1", Kind: "Method", Name: "Build", StartLine: 10, EndLine: 40}, // loc 31
		{ID: "m2", Kind: "Method", Name: "Run", StartLine: 41, EndLine: 46},   // loc 6
		{ID: "F", Kind: "Function", Name: "Helper", StartLine: 50, EndLine: 60},
		{ID: "K", Kind: "Constant", Name: "Max", StartLine: 61, EndLine: 61},
	}
	container := map[string]string{"m1": "Svc", "m2": "Svc"}
	box := layout.Rect{X: 0, Y: 0, W: 1000, H: 1000}
	sl := arrangeSymbols(syms, container, box)

	// 容器聚合：Svc 含 2 成员；容器自身也作为可见 seed，方法归该容器组。
	if sl.memberCount["Svc"] != 2 {
		t.Fatalf("Svc memberCount = %d, want 2", sl.memberCount["Svc"])
	}
	if _, ok := sl.seed["Svc"]; !ok {
		t.Fatal("容器 Svc 应参与统一可见符号布局")
	}
	// 所有可见符号都有种子矩形。
	for _, id := range []string{"Svc", "m1", "m2", "F", "K"} {
		if _, ok := sl.seed[id]; !ok {
			t.Fatalf("符号 %s 缺种子矩形", id)
		}
	}
	// 容器及其方法归到容器组 "C:Svc"；自由函数/常量归 kind 组（不进容器组）。
	if sl.groupOf["Svc"] != "C:Svc" {
		t.Fatalf("容器未归自身容器组：Svc=%q want C:Svc", sl.groupOf["Svc"])
	}
	if sl.groupOf["m1"] != "C:Svc" || sl.groupOf["m2"] != "C:Svc" {
		t.Fatalf("方法未归容器组：m1=%q m2=%q want C:Svc", sl.groupOf["m1"], sl.groupOf["m2"])
	}
	if sl.groupOf["F"] == "C:Svc" {
		t.Fatalf("自由函数 F 不应归 Svc 容器组（got %q）", sl.groupOf["F"])
	}
	if sl.groupOf["F"] != "G:func" || sl.groupOf["K"] != "G:const" {
		t.Fatalf("kind 分组错：F=%q(want G:func) K=%q(want G:const)", sl.groupOf["F"], sl.groupOf["K"])
	}
	inside := func(r, o layout.Rect) bool {
		return r.X >= o.X-1e-6 && r.Y >= o.Y-1e-6 && r.Right() <= o.Right()+1e-6 && r.Bottom() <= o.Bottom()+1e-6
	}
	// 面积∝LOC（同容器内）：m1(loc31) 面积 > m2(loc6)。
	area := func(r layout.Rect) float64 { return r.W * r.H }
	if !(area(sl.seed["m1"]) > area(sl.seed["m2"])) {
		t.Fatalf("面积未随 LOC：m1=%.1f m2=%.1f", area(sl.seed["m1"]), area(sl.seed["m2"]))
	}
	// 中心优先：无 degree 时，最大的函数/方法 symbol 落在文件中心。
	distToCenter := func(r layout.Rect) float64 {
		return math.Hypot(r.CenterX()-box.CenterX(), r.CenterY()-box.CenterY())
	}
	if d := distToCenter(sl.seed["m1"]); d > 1e-6 {
		t.Fatalf("最大函数/方法未落中心：dist=%.6f rect=%+v", d, sl.seed["m1"])
	}
	// 种子全在 box 内。
	for id, r := range sl.seed {
		if !inside(r, box) {
			t.Fatalf("符号 %s %+v 越出 box", id, r)
		}
	}
	// 确定性。
	sl2 := arrangeSymbols(syms, container, box)
	if len(sl2.seed) != len(sl.seed) || len(sl2.memberCount) != len(sl.memberCount) {
		t.Fatal("arrangeSymbols 不确定")
	}
	for id, r := range sl.seed {
		if sl2.seed[id] != r {
			t.Fatalf("arrangeSymbols 不确定：%s %+v vs %+v", id, r, sl2.seed[id])
		}
	}
}

func TestArrangeSymbolsInProvinceRadial(t *testing.T) {
	province := [][][2]float64{{
		{0, 0}, {420, 0}, {420, 140}, {140, 140}, {140, 420}, {0, 420},
	}}
	box := layout.Rect{X: 0, Y: 0, W: 420, H: 420}
	syms := []csneo4j.ProjectSymbol{
		{ID: "fn:main", Kind: "Function", Name: "Main", StartLine: 1, EndLine: 80},
		{ID: "fn:helper", Kind: "Function", Name: "Helper", StartLine: 81, EndLine: 105},
		{ID: "type:svc", Kind: "Struct", Name: "Service", StartLine: 106, EndLine: 118},
		{ID: "const:max", Kind: "Constant", Name: "Max", StartLine: 119, EndLine: 119},
		{ID: "var:cache", Kind: "Variable", Name: "Cache", StartLine: 120, EndLine: 124},
		{ID: "type:mode", Kind: "Enum", Name: "Mode", StartLine: 125, EndLine: 135},
	}

	region := newFileRegion("f.go", box, province)
	sl := arrangeSymbolsInRegion(syms, nil, nil, region)
	if len(sl.seed) != len(syms) {
		t.Fatalf("seed count = %d, want %d", len(sl.seed), len(syms))
	}
	for id, r := range sl.seed {
		p := point2{x: r.CenterX(), y: r.CenterY()}
		if !pointInProvince(p, province) {
			t.Fatalf("symbol %s center %+v 不在 province 内，rect=%+v", id, p, r)
		}
	}
	dist := func(id string) float64 {
		r := sl.seed[id]
		return math.Hypot(r.CenterX()-region.VisualCenter.x, r.CenterY()-region.VisualCenter.y)
	}
	if !(dist("fn:main") < dist("type:svc") && dist("fn:main") < dist("var:cache")) {
		t.Fatalf("函数未优先靠中心：main=%.2f type=%.2f var=%.2f", dist("fn:main"), dist("type:svc"), dist("var:cache"))
	}
	sl2 := arrangeSymbolsInRegion(syms, nil, nil, region)
	for id, r := range sl.seed {
		if sl2.seed[id] != r {
			t.Fatalf("province 径向布局不确定：%s %+v vs %+v", id, r, sl2.seed[id])
		}
	}
}

func TestArrangeSymbolsByDegreeInProvinceRanksConnectedSymbolsNearCenter(t *testing.T) {
	province := [][][2]float64{{{0, 0}, {600, 0}, {600, 420}, {0, 420}}}
	box := layout.Rect{X: 0, Y: 0, W: 600, H: 420}
	syms := []csneo4j.ProjectSymbol{
		{ID: "hub", Kind: "Variable", Name: "Hub", StartLine: 50, EndLine: 50},
		{ID: "mid", Kind: "Function", Name: "Mid", StartLine: 1, EndLine: 80},
		{ID: "low", Kind: "Method", Name: "Low", StartLine: 90, EndLine: 110},
		{ID: "cold", Kind: "Function", Name: "Cold", StartLine: 120, EndLine: 160},
	}
	degree := map[string]int{"hub": 9, "mid": 3, "low": 1}

	region := newFileRegion("f.go", box, province)
	sl := arrangeSymbolsInRegion(syms, nil, degree, region)
	if sl.rank["hub"] != 0 {
		t.Fatalf("高连接 hub rank=%d，期望 0", sl.rank["hub"])
	}
	if !(sl.rank["hub"] < sl.rank["mid"] && sl.rank["mid"] < sl.rank["low"] && sl.rank["low"] < sl.rank["cold"]) {
		t.Fatalf("rank 未按 degree 优先：hub=%d mid=%d low=%d cold=%d", sl.rank["hub"], sl.rank["mid"], sl.rank["low"], sl.rank["cold"])
	}

	dist := func(id string) float64 {
		r := sl.seed[id]
		return math.Hypot(r.CenterX()-region.VisualCenter.x, r.CenterY()-region.VisualCenter.y)
	}
	if !(dist("hub") <= dist("mid") && dist("mid") <= dist("low")) {
		t.Fatalf("连接数高的符号未更靠中心：hub=%.2f mid=%.2f low=%.2f", dist("hub"), dist("mid"), dist("low"))
	}
	if !math.IsInf(sl.nearestSpacing["hub"], 1) {
		t.Fatalf("首个符号 nearestSpacing = %.2f，期望 +Inf", sl.nearestSpacing["hub"])
	}
	if sl.nearestSpacing["mid"] <= 0 || math.IsInf(sl.nearestSpacing["mid"], 0) {
		t.Fatalf("mid nearestSpacing = %.2f，期望有限正数", sl.nearestSpacing["mid"])
	}
	if !(sl.visibilityRank["hub"] > sl.visibilityRank["mid"] && sl.visibilityRank["mid"] > sl.visibilityRank["low"]) {
		t.Fatalf("visibilityRank 未按显示优先级递减：hub=%d mid=%d low=%d", sl.visibilityRank["hub"], sl.visibilityRank["mid"], sl.visibilityRank["low"])
	}
	for id, r := range sl.seed {
		p := point2{x: r.CenterX(), y: r.CenterY()}
		if !pointInProvince(p, province) {
			t.Fatalf("symbol %s center %+v 不在 province 内，rect=%+v", id, p, r)
		}
	}
}

func TestArrangeSymbolsInRegionHonorsBoundaryClearance(t *testing.T) {
	province := [][][2]float64{{{0, 0}, {800, 0}, {800, 520}, {0, 520}}}
	box := layout.Rect{X: 0, Y: 0, W: 800, H: 520}
	syms := []csneo4j.ProjectSymbol{
		{ID: "hub", Kind: "Function", Name: "Hub", StartLine: 1, EndLine: 80},
		{ID: "a", Kind: "Method", Name: "A", StartLine: 81, EndLine: 100},
		{ID: "b", Kind: "Method", Name: "B", StartLine: 101, EndLine: 120},
		{ID: "c", Kind: "Struct", Name: "C", StartLine: 121, EndLine: 140},
		{ID: "d", Kind: "Function", Name: "D", StartLine: 141, EndLine: 160},
		{ID: "e", Kind: "Constant", Name: "E", StartLine: 161, EndLine: 161},
		{ID: "f", Kind: "Variable", Name: "F", StartLine: 162, EndLine: 166},
		{ID: "g", Kind: "Enum", Name: "G", StartLine: 167, EndLine: 180},
	}
	region := newFileRegion("f.go", box, province)
	const clearance = 72.0

	sl := arrangeSymbolsInRegionWithOptions(syms, nil, map[string]int{"hub": 20}, region, symbolLayoutOptions{minBoundaryClearance: clearance})
	if len(sl.anchor) != len(syms) {
		t.Fatalf("anchors = %d, want %d", len(sl.anchor), len(syms))
	}
	for id, p := range sl.anchor {
		if !region.Contains(p) {
			t.Fatalf("symbol %s anchor %+v 不在 FileRegion 内", id, p)
		}
		if d := region.DistanceToBoundary(p); d+1e-6 < clearance {
			t.Fatalf("symbol %s boundary clearance %.2f < %.2f (p=%+v)", id, d, clearance, p)
		}
	}
}

func TestSymbolMinZoomForBoundaryClearance(t *testing.T) {
	proj := projection{cx: 0, cy: 0, scale: targetSpanDeg / 3000.0}
	requiredWorld := symbolBoundaryClearanceWorld(proj)
	if requiredWorld <= 0 {
		t.Fatalf("requiredWorld = %.6f, want > 0", requiredWorld)
	}
	if z := symbolMinZoomForBoundaryClearance(proj, requiredWorld*1.01); z != symbolSafetyReferenceZoom {
		t.Fatalf("min zoom for sufficient clearance = %.2f, want %.2f", z, symbolSafetyReferenceZoom)
	}
	z := symbolMinZoomForBoundaryClearance(proj, requiredWorld*0.5)
	if z <= symbolSafetyReferenceZoom || z > symbolSafetyMaxZoom {
		t.Fatalf("min zoom for small clearance = %.2f, want (%.2f, %.2f]", z, symbolSafetyReferenceZoom, symbolSafetyMaxZoom)
	}
	if got, want := worldToPixelsAtZoom(requiredWorld*0.5, proj, z), symbolBoundaryClearancePxAtZoom(z); got+1e-6 < want {
		t.Fatalf("returned zoom does not satisfy clearance: got %.2fpx want %.2fpx at z %.2f", got, want, z)
	}
}

func TestSymbolRevealZoomForNeighborSpacing(t *testing.T) {
	proj := projection{cx: 0, cy: 0, scale: targetSpanDeg / 3000.0}
	requiredWorld := pixelsToWorldAtZoom(symbolNeighborSpacingPxAtZoom(symbolSafetyReferenceZoom), proj, symbolSafetyReferenceZoom)
	if requiredWorld <= 0 {
		t.Fatalf("requiredWorld = %.6f, want > 0", requiredWorld)
	}
	if z := symbolRevealZoomForNeighborSpacing(proj, math.Inf(1)); z != symbolSafetyReferenceZoom {
		t.Fatalf("first symbol reveal zoom = %.2f, want %.2f", z, symbolSafetyReferenceZoom)
	}
	if z := symbolRevealZoomForNeighborSpacing(proj, requiredWorld*1.01); z != symbolSafetyReferenceZoom {
		t.Fatalf("reveal zoom for sufficient spacing = %.2f, want %.2f", z, symbolSafetyReferenceZoom)
	}
	z := symbolRevealZoomForNeighborSpacing(proj, requiredWorld*0.5)
	if z <= symbolSafetyReferenceZoom || z > symbolSafetyMaxZoom {
		t.Fatalf("reveal zoom for tight spacing = %.2f, want (%.2f, %.2f]", z, symbolSafetyReferenceZoom, symbolSafetyMaxZoom)
	}
	if got, want := worldToPixelsAtZoom(requiredWorld*0.5, proj, z), symbolNeighborSpacingPxAtZoom(z); got+1e-6 < want {
		t.Fatalf("returned zoom does not satisfy spacing: got %.2fpx want %.2fpx at z %.2f", got, want, z)
	}
}

func TestArrangeSymbolsInRegionUsesFileProvinceCenter(t *testing.T) {
	oldRect := layout.Rect{X: 20, Y: 260, W: 140, H: 100}
	province := [][][2]float64{{{0, 0}, {600, 0}, {600, 400}, {0, 400}}}
	region := buildFileRegions(map[string]layout.Rect{"f.go": oldRect}, map[string][][][2]float64{"f.go": province})["f.go"]
	syms := []csneo4j.ProjectSymbol{
		{ID: "hub", Kind: "Function", Name: "Hub", StartLine: 1, EndLine: 80},
		{ID: "s1", Kind: "Function", Name: "S1", StartLine: 81, EndLine: 100},
		{ID: "s2", Kind: "Method", Name: "S2", StartLine: 101, EndLine: 120},
		{ID: "s3", Kind: "Struct", Name: "S3", StartLine: 121, EndLine: 140},
		{ID: "s4", Kind: "Constant", Name: "S4", StartLine: 141, EndLine: 141},
		{ID: "s5", Kind: "Variable", Name: "S5", StartLine: 142, EndLine: 145},
		{ID: "s6", Kind: "Function", Name: "S6", StartLine: 146, EndLine: 170},
		{ID: "s7", Kind: "Method", Name: "S7", StartLine: 171, EndLine: 190},
		{ID: "s8", Kind: "Enum", Name: "S8", StartLine: 191, EndLine: 210},
	}
	sl := arrangeSymbolsInRegion(syms, nil, map[string]int{"hub": 20}, region)
	if sl.rank["hub"] != 0 {
		t.Fatalf("hub rank=%d，期望 0", sl.rank["hub"])
	}
	hub := sl.anchor["hub"]
	if d := math.Hypot(hub.x-region.VisualCenter.x, hub.y-region.VisualCenter.y); d > 1e-6 {
		t.Fatalf("hub 未落在 FileRegion visual center：dist=%.6f hub=%+v center=%+v", d, hub, region.VisualCenter)
	}
	outsideOldRect := 0
	for id, p := range sl.anchor {
		if !region.Contains(p) {
			t.Fatalf("symbol %s anchor %+v 不在 FileRegion 内", id, p)
		}
		if !pointInRect(p, oldRect) {
			outsideOldRect++
		}
	}
	if outsideOldRect < 3 {
		t.Fatalf("只有 %d 个符号落在旧 rect 外，说明仍被旧矩形束缚", outsideOldRect)
	}
}

func TestFileBackboneGateUsesFileRegionBoundary(t *testing.T) {
	regions := buildFileRegions(
		map[string]layout.Rect{
			"a.go": {X: 20, Y: 260, W: 140, H: 100},
			"b.go": {X: 1020, Y: 260, W: 140, H: 100},
		},
		map[string][][][2]float64{
			"a.go": {{{0, 0}, {600, 0}, {600, 400}, {0, 400}}},
			"b.go": {{{1000, 0}, {1600, 0}, {1600, 400}, {1000, 400}}},
		},
	)
	bbs := buildFileBackbones(regions, map[string]string{"a.go": "c", "b.go": "c"})
	bb := bbs["c"]
	if bb == nil {
		t.Fatal("missing file backbone")
	}
	ai, bi := bb.idx["a.go"], bb.idx["b.go"]
	g := bb.gate(ai, bi)
	if g[0] < 590 {
		t.Fatalf("gate x=%.2f，仍像旧 rect 边界；期望接近 FileRegion 右边界 600", g[0])
	}
}

// TestComputeSymbolTerritories 验证符号平滑色块：在文件省内出环、铺到省内、确定性。
func TestComputeSymbolTerritories(t *testing.T) {
	// 一个矩形省（文件省），内含 3 个符号种子。
	province := [][][2]float64{{{0, 0}, {300, 0}, {300, 200}, {0, 200}}}
	symRects := map[string]layout.Rect{
		"a": {X: 20, Y: 20, W: 60, H: 60},
		"b": {X: 120, Y: 20, W: 60, H: 60},
		"c": {X: 220, Y: 20, W: 60, H: 60},
	}
	groupOf := map[string]string{"a": "C:T", "b": "C:T", "c": "G:func"}
	sym, grp := computeSymbolTerritories(symRects, groupOf, province, 80)
	for _, id := range []string{"a", "b", "c"} {
		if len(sym[id]) == 0 {
			t.Fatalf("符号 %s 无平滑色块", id)
		}
		for _, r := range sym[id] {
			if len(r) < 8 {
				t.Fatalf("符号 %s 环点数 %d 过少（应已 Chaikin 平滑）", id, len(r))
			}
		}
	}
	// 容器组 C:T（a+b）有区；G:func（c）有区。
	if len(grp["C:T"]) == 0 || len(grp["G:func"]) == 0 {
		t.Fatalf("组区缺失：C:T=%d G:func=%d", len(grp["C:T"]), len(grp["G:func"]))
	}
	// 确定性。
	sym2, _ := computeSymbolTerritories(symRects, groupOf, province, 80)
	if len(sym2) != len(sym) {
		t.Fatal("computeSymbolTerritories 不确定")
	}
}

func samePt(a, b []float64) bool {
	return len(a) == 2 && len(b) == 2 && a[0] == b[0] && a[1] == b[1]
}

func mustJSON(t *testing.T, v any) string {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	return string(b)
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
