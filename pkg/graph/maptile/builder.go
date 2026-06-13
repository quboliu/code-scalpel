// Package maptile 把后端固化的地图布局（pkg/graph/layout）物化成分发瓦片（ADR 0023 /
// 设计 D6/D8）。产物是 protobuf 列式载荷（proto/map/v1），存 PG bytea，前端解码近零
// 转换灌 deck.gl typed array。
//
// ADR 0023 修订 R 后边路由由 ELK 在布局预计算时一次性产出（layout.Result.EdgeRoutes），
// 本产线不再在瓦片时跑 A* 街道路由——只把预计算好的正交边路由分流到各 LOD：
//   - LOD 0（城市轮廓）= 社区色块 + 社区间边（低清层随 manifest 永驻，D8），无瓦片。
//   - LOD 1（城区）= 社区容器按空间网格切瓦片。
//   - LOD 2（街区）= 文件卡片 + 社区内边路由 + 标签，按空间网格切瓦片。
package maptile

import (
	"context"
	"fmt"
	"math"
	"path"
	"sort"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
	mapv1 "github.com/quboliu/code-scalpel/backend/proto/map/v1"
)

// LOD 常量。0 走 manifest 低清层，1/2 出瓦片。
const (
	LODOverview = 0 // 城市轮廓：社区 + 社区间边（manifest 永驻）
	LODDistrict = 1 // 城区：社区容器瓦片
	LODBlock    = 2 // 街区：文件卡片 + 社区内边 + 标签瓦片
)

// 道路类型（与 proto RoadColumns.road_type 对齐）。社区内边=street，社区间边=trunk。
const (
	roadStreet = 0
	roadRamp   = 1
	roadTrunk  = 2
)

// Options 控制瓦片产线。
type Options struct {
	// BaseCellSize：LOD 2 瓦片的世界边长。<=0 时按世界尺寸自适应。
	BaseCellSize float64
	// MaxCellsPerAxis：每 LOD 每轴瓦片数上限（成本/数量护栏）。默认 64。
	MaxCellsPerAxis int
	// LabelCharWidth/LabelHeight：标签碰撞估算的字符宽 + 行高（世界单位）。
	LabelCharWidth float64
	LabelHeight    float64
	// MaxLabelChars：标签文本截断长度。
	MaxLabelChars int
}

func (o Options) withDefaults() Options {
	if o.MaxCellsPerAxis <= 0 {
		o.MaxCellsPerAxis = 64
	}
	if o.LabelCharWidth <= 0 {
		o.LabelCharWidth = 26
	}
	if o.LabelHeight <= 0 {
		o.LabelHeight = 40
	}
	if o.MaxLabelChars <= 0 {
		o.MaxLabelChars = 28
	}
	return o
}

// BuildInput 是一次瓦片产线输入。
type BuildInput struct {
	ProjectID     string
	LayoutVersion string
	Result        *layout.Result
	LayoutOpts    layout.Options
	Opts          Options
}

// BuildOutput 是产线产物：manifest + 全套瓦片。
type BuildOutput struct {
	Manifest *mapv1.MapManifest
	Tiles    []*mapv1.MapTile
	Stats    BuildStats
}

// BuildStats 是产线可观测指标。边路由已在布局预计算时产好，这里只统计分流后的条数。
type BuildStats struct {
	StreetCount int           // 社区内边路由条数（LOD 2 道路）
	TrunkCount  int           // 社区间边路由条数（低清层干道）
	BucketDur   time.Duration // 边路由分流到瓦片耗时
}

// Build 物化瓦片。ctx 全程被尊重（设计 A）：取消则尽早返回 error。
func Build(ctx context.Context, in BuildInput) (*BuildOutput, error) {
	if in.Result == nil {
		return nil, fmt.Errorf("maptile: nil layout result")
	}
	if ctx == nil {
		ctx = context.Background()
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	opts := in.Opts.withDefaults()
	res := in.Result

	bounds := worldBounds(res)
	gridZ2 := newGridParams(bounds, opts.BaseCellSize, opts.MaxCellsPerAxis)
	gridZ1 := newGridParams(bounds, gridZ2.GetCellSize()*2, opts.MaxCellsPerAxis)

	tiles := newTileSet(in.ProjectID, in.LayoutVersion)

	// LOD 1：社区容器（城区）。
	for _, c := range res.Communities {
		if c.Bounds.W <= 0 || c.Bounds.H <= 0 {
			continue
		}
		cx, cy := gridZ1.cellOf(c.Bounds.CenterX(), c.Bounds.CenterY())
		t := tiles.get(LODDistrict, cx, cy)
		appendNode(t.nodes, c.ID, c.Bounds, int(layout.LevelCommunity), c.ID, 0, c.NodeCount)
	}

	// LOD 2：文件卡片（街区）。
	for _, b := range res.Blocks {
		if b.Rect.W <= 0 || b.Rect.H <= 0 {
			continue
		}
		cx, cy := gridZ2.cellOf(b.Rect.CenterX(), b.Rect.CenterY())
		t := tiles.get(LODBlock, cx, cy)
		appendNode(t.nodes, b.FileID, b.Rect, int(layout.LevelFile), b.CommunityID, b.AreaTier, b.SymbolCount)
	}

	// 边路由分流：社区内边 → LOD 2 道路瓦片；社区间边 → manifest 低清层（buildLowClarity）。
	stats := bucketEdgeRoutes(ctx, res, gridZ2, tiles)
	if err := ctx.Err(); err != nil {
		return nil, err
	}

	// 标签：社区级（manifest 永驻）+ 文件级（LOD 2 瓦片）。
	communityLabels := buildCommunityLabels(res, opts)
	placeFileLabels(res, opts, gridZ2, tiles)

	manifest := &mapv1.MapManifest{
		ProjectId:     in.ProjectID,
		LayoutVersion: in.LayoutVersion,
		Bounds:        bounds,
		Thresholds:    &mapv1.LodThresholds{Z1MaxPx: 8, Z2MinPx: 8, Z2MaxPx: 40},
		Lods:          []int32{LODOverview, LODDistrict, LODBlock},
		Grids: map[int32]*mapv1.GridParams{
			LODDistrict: gridZ1.GridParams,
			LODBlock:    gridZ2.GridParams,
		},
		CellIndex:       tiles.cellIndex(),
		LowClarity:      buildLowClarity(res),
		CommunityLabels: communityLabels,
		NodeCount:       int32(res.Stats.NodeCount),
		FileCount:       int32(res.Stats.FileCount),
		CommunityCount:  int32(len(res.Communities)),
	}

	return &BuildOutput{Manifest: manifest, Tiles: tiles.list(), Stats: stats}, nil
}

// ctxCheckStride 是长循环里检查 ctx 取消的步长。
const ctxCheckStride = 1024

// bucketEdgeRoutes 把预计算好的 ELK 边路由分流到瓦片：社区内边（!CrossCommunity）
// 按首点所在 cell 投入 LOD 2 道路列；社区间边交给 buildLowClarity 进低清层。
// 全程响应 ctx 取消（设计 A）。边路由确定性已由 layout.Result.EdgeRoutes 排序保证。
func bucketEdgeRoutes(ctx context.Context, res *layout.Result, grid gridParams, tiles *tileSet) BuildStats {
	var stats BuildStats
	start := time.Now()
	for i := range res.EdgeRoutes {
		if i%ctxCheckStride == 0 && ctx.Err() != nil {
			break
		}
		e := &res.EdgeRoutes[i]
		if e.CrossCommunity {
			stats.TrunkCount++
			continue // 社区间边进低清层
		}
		bucketRoad(tiles, grid, e.Points, e.CornerRadius, roadEdgeWidth(e.Weight), roadStreet, e.SemanticClass)
		stats.StreetCount++
	}
	stats.BucketDur = time.Since(start)
	return stats
}

// roadEdgeWidth 把聚合流量映射为道路粗细（对数压缩，避免超大边碾压视觉）。
func roadEdgeWidth(weight int) float64 {
	if weight <= 1 {
		return 1
	}
	return 1 + math.Log1p(float64(weight))
}

// bucketRoad 把一条折线按其首点所在 cell 投入 LOD 2 瓦片的道路列。
func bucketRoad(tiles *tileSet, grid gridParams, points [][2]float64, cornerRadius, width float64, roadType int, class string) {
	if len(points) < 2 {
		return
	}
	cx, cy := grid.cellOf(points[0][0], points[0][1])
	t := tiles.get(LODBlock, cx, cy)
	r := t.roads
	if len(r.Offset) == 0 {
		r.Offset = append(r.Offset, 0)
	}
	for _, pt := range points {
		r.Points = append(r.Points, pt[0], pt[1])
	}
	r.Offset = append(r.Offset, int32(len(r.Points)/2))
	r.Width = append(r.Width, width)
	r.RoadType = append(r.RoadType, int32(roadType))
	r.CornerTier = append(r.CornerTier, int32(cornerRadius))
	r.SemanticClass = append(r.SemanticClass, class)
}

func worldBounds(res *layout.Result) *mapv1.WorldBounds {
	minX, minY := math.Inf(1), math.Inf(1)
	maxX, maxY := math.Inf(-1), math.Inf(-1)
	upd := func(r layout.Rect) {
		if r.W <= 0 || r.H <= 0 {
			return
		}
		minX = math.Min(minX, r.X)
		minY = math.Min(minY, r.Y)
		maxX = math.Max(maxX, r.Right())
		maxY = math.Max(maxY, r.Bottom())
	}
	for _, c := range res.Communities {
		upd(c.Bounds)
	}
	for _, b := range res.Blocks {
		upd(b.Rect)
	}
	if math.IsInf(minX, 1) {
		return &mapv1.WorldBounds{MinX: 0, MinY: 0, MaxX: 1, MaxY: 1}
	}
	return &mapv1.WorldBounds{MinX: minX, MinY: minY, MaxX: maxX, MaxY: maxY}
}

// buildLowClarity 构造 z0/z1 全量低清层（D8）：社区色块 + 社区间边（作为干道几何）。
// ELK 已把每对社区聚合成一条社区间边（buildLayoutGraph），故每对一条 TrunkLine。
func buildLowClarity(res *layout.Result) *mapv1.LowClarityLayer {
	low := &mapv1.LowClarityLayer{}
	for _, c := range res.Communities {
		low.CommunityId = append(low.CommunityId, c.ID)
		low.CommunityX = append(low.CommunityX, c.Bounds.X)
		low.CommunityY = append(low.CommunityY, c.Bounds.Y)
		low.CommunityW = append(low.CommunityW, c.Bounds.W)
		low.CommunityH = append(low.CommunityH, c.Bounds.H)
		low.CommunityNodeCount = append(low.CommunityNodeCount, int32(c.NodeCount))
	}
	for i := range res.EdgeRoutes {
		e := &res.EdgeRoutes[i]
		if !e.CrossCommunity {
			continue
		}
		pts := make([]float64, 0, len(e.Points)*2)
		for _, p := range e.Points {
			pts = append(pts, p[0], p[1])
		}
		low.Trunks = append(low.Trunks, &mapv1.TrunkLine{
			Id:            e.CommunityA + "|" + e.CommunityB,
			Points:        pts,
			Width:         roadEdgeWidth(e.Weight),
			DominantClass: e.SemanticClass,
			TotalFlow:     int32(e.Weight),
			CornerRadius:  e.CornerRadius,
			CommunityA:    e.CommunityA,
			CommunityB:    e.CommunityB,
		})
	}
	return low
}

// buildCommunityLabels 社区级标签：重要度=NodeCount，世界尺度贪心碰撞消解。
func buildCommunityLabels(res *layout.Result, opts Options) *mapv1.LabelSet {
	type cand struct {
		x, y       float64
		text       string
		importance int
	}
	cands := make([]cand, 0, len(res.Communities))
	for _, c := range res.Communities {
		if c.Bounds.W <= 0 {
			continue
		}
		cands = append(cands, cand{
			x:          c.Bounds.CenterX(),
			y:          c.Bounds.Y + opts.LabelHeight,
			text:       labelText(c.ID, c.PackageIDs, opts.MaxLabelChars),
			importance: c.NodeCount,
		})
	}
	sort.SliceStable(cands, func(i, j int) bool {
		if cands[i].importance != cands[j].importance {
			return cands[i].importance > cands[j].importance
		}
		return cands[i].text < cands[j].text
	})
	set := &mapv1.LabelSet{}
	placed := make([]layout.Rect, 0, len(cands))
	for _, c := range cands {
		box := labelBox(c.x, c.y, c.text, opts)
		if overlapsAny(box, placed) {
			continue
		}
		placed = append(placed, box)
		set.X = append(set.X, c.x)
		set.Y = append(set.Y, c.y)
		set.Text = append(set.Text, c.text)
		set.Importance = append(set.Importance, int32(c.importance))
		set.MinLod = append(set.MinLod, LODOverview)
	}
	return set
}

// placeFileLabels 文件级标签：重要度=SymbolCount，贪心碰撞消解后按锚点 cell 投入
// LOD 2 瓦片。
func placeFileLabels(res *layout.Result, opts Options, grid gridParams, tiles *tileSet) {
	type cand struct {
		x, y       float64
		text       string
		importance int
	}
	cands := make([]cand, 0, len(res.Blocks))
	for _, b := range res.Blocks {
		if b.Rect.W <= 0 {
			continue
		}
		cands = append(cands, cand{
			x:          b.Rect.CenterX(),
			y:          b.Rect.Y + opts.LabelHeight*0.6,
			text:       baseName(b.FileID, opts.MaxLabelChars),
			importance: b.SymbolCount,
		})
	}
	sort.SliceStable(cands, func(i, j int) bool {
		if cands[i].importance != cands[j].importance {
			return cands[i].importance > cands[j].importance
		}
		return cands[i].text < cands[j].text
	})
	placed := make([]layout.Rect, 0, len(cands))
	for _, c := range cands {
		box := labelBox(c.x, c.y, c.text, opts)
		if overlapsAny(box, placed) {
			continue
		}
		placed = append(placed, box)
		cx, cy := grid.cellOf(c.x, c.y)
		t := tiles.get(LODBlock, cx, cy)
		t.labels.X = append(t.labels.X, c.x)
		t.labels.Y = append(t.labels.Y, c.y)
		t.labels.Text = append(t.labels.Text, c.text)
		t.labels.Importance = append(t.labels.Importance, int32(c.importance))
		t.labels.MinLod = append(t.labels.MinLod, LODBlock)
	}
}

func labelBox(x, y float64, text string, opts Options) layout.Rect {
	w := float64(len([]rune(text))) * opts.LabelCharWidth
	return layout.Rect{X: x - w/2, Y: y - opts.LabelHeight/2, W: w, H: opts.LabelHeight}
}

func overlapsAny(box layout.Rect, placed []layout.Rect) bool {
	for _, p := range placed {
		if box.X < p.X+p.W && p.X < box.X+box.W && box.Y < p.Y+p.H && p.Y < box.Y+box.H {
			return true
		}
	}
	return false
}

func labelText(id string, pkgs []string, maxChars int) string {
	if len(pkgs) > 0 && pkgs[0] != "" {
		return baseName(pkgs[0], maxChars)
	}
	return truncate(id, maxChars)
}

func baseName(p string, maxChars int) string {
	p = strings.TrimSpace(p)
	if p == "" {
		return ""
	}
	if i := strings.LastIndexAny(p, "/\\"); i >= 0 && i+1 < len(p) {
		p = p[i+1:]
	} else {
		p = path.Base(p)
	}
	return truncate(p, maxChars)
}

func truncate(s string, maxChars int) string {
	r := []rune(s)
	if len(r) <= maxChars {
		return s
	}
	if maxChars <= 1 {
		return string(r[:maxChars])
	}
	return string(r[:maxChars-1]) + "…"
}
