// Package maptile 把后端固化的地图布局（pkg/graph/layout）物化成分发瓦片（ADR 0023 /
// 设计 D6/D8 + 修订 R2）。产物是 protobuf 列式载荷（proto/map/v1），存 PG bytea，前端解码
// 近零转换灌 deck.gl typed array。
//
// 边路由由 ELK 在布局预计算时一次性产出（layout.Result.EdgeRoutes），本产线不重算路由，
// 只把预计算好的正交端口边路由 + 卡片 + 容器分流到各 LOD：
//   - LOD 0/1（城市轮廓 / 城区）= 容器盒（社区/包）+ 社区间聚合边，随 manifest 低清层永驻
//     （D8），不出瓦片。
//   - LOD 2（街区）= 文件卡片 + 社区内边路由（逐边 bendpoints/端口/箭头/语义类）+ 标签，
//     按空间网格切瓦片。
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

// LOD 常量。0/1 走 manifest 低清层，2 出瓦片。
const (
	LODOverview = 0 // 城市轮廓：容器 + 社区间边（manifest 永驻）
	LODDistrict = 1 // 城区：容器（manifest 永驻，不再单独出瓦片）
	LODBlock    = 2 // 街区：文件卡片 + 社区内边 + 标签瓦片
)

// 标签 kind（与 proto LabelSet.kind 对齐）。
const (
	labelContainer = 0 // 容器 / 社区名
	labelCard      = 1 // 文件卡片标题
	labelEdge      = 2 // 边语义类文案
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
	// MaxEdgeLabels：边标签布点上限（成本护栏，避免大图逐边布标签的 O(n²) 碰撞爆炸）。
	MaxEdgeLabels int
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
	if o.MaxEdgeLabels <= 0 {
		o.MaxEdgeLabels = 4000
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
	IntraEdgeCount int           // 社区内边路由条数（LOD 2 瓦片边）
	InterEdgeCount int           // 社区间边路由条数（低清层边）
	BucketDur      time.Duration // 边路由分流到瓦片耗时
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

	tiles := newTileSet(in.ProjectID, in.LayoutVersion)

	// LOD 2：文件卡片（街区）。标题=文件名，副标题=包名。
	for _, b := range res.Blocks {
		if b.Rect.W <= 0 || b.Rect.H <= 0 {
			continue
		}
		cx, cy := gridZ2.cellOf(b.Rect.CenterX(), b.Rect.CenterY())
		t := tiles.get(LODBlock, cx, cy)
		appendCard(t.cards, b, baseName(b.FileID, opts.MaxLabelChars), baseName(b.PackageID, opts.MaxLabelChars))
	}

	// 边路由分流：社区内边 → LOD 2 瓦片；社区间边 → manifest 低清层（buildLowClarity）。
	stats := bucketEdgeRoutes(ctx, res, gridZ2, tiles)
	if err := ctx.Err(); err != nil {
		return nil, err
	}

	// 标签：社区级（manifest，kind=0）+ 卡片级（LOD 2，kind=1）+ 边级（LOD 2，kind=2）。
	communityLabels := buildCommunityLabels(res, opts)
	placed := placeCardLabels(res, opts, gridZ2, tiles)
	placeEdgeLabels(res, opts, gridZ2, tiles, placed)

	manifest := &mapv1.MapManifest{
		ProjectId:     in.ProjectID,
		LayoutVersion: in.LayoutVersion,
		Bounds:        bounds,
		Thresholds:    &mapv1.LodThresholds{Z1MaxPx: 8, Z2MinPx: 8, Z2MaxPx: 40},
		Lods:          []int32{LODOverview, LODDistrict, LODBlock},
		Grids: map[int32]*mapv1.GridParams{
			LODBlock: gridZ2.GridParams,
		},
		CellIndex:       tiles.cellIndex(),
		LowClarity:      buildLowClarity(res, opts),
		CommunityLabels: communityLabels,
		NodeCount:       int32(res.Stats.NodeCount),
		FileCount:       int32(res.Stats.FileCount),
		CommunityCount:  int32(len(res.Communities)),
	}

	return &BuildOutput{Manifest: manifest, Tiles: tiles.list(), Stats: stats}, nil
}

// ctxCheckStride 是长循环里检查 ctx 取消的步长。
const ctxCheckStride = 1024

// bucketEdgeRoutes 把预计算好的 ELK 边路由分流到瓦片：社区内边（!CrossCommunity）按首点
// 所在 cell 投入 LOD 2 瓦片的边列；社区间边交给 buildLowClarity 进低清层。全程响应 ctx
// 取消（设计 A）。边路由确定性已由 layout.Result.EdgeRoutes 排序保证。
func bucketEdgeRoutes(ctx context.Context, res *layout.Result, grid gridParams, tiles *tileSet) BuildStats {
	var stats BuildStats
	start := time.Now()
	for i := range res.EdgeRoutes {
		if i%ctxCheckStride == 0 && ctx.Err() != nil {
			break
		}
		e := &res.EdgeRoutes[i]
		if e.CrossCommunity {
			stats.InterEdgeCount++
			continue // 社区间边进低清层
		}
		if len(e.Points) < 2 {
			continue
		}
		cx, cy := grid.cellOf(e.Points[0][0], e.Points[0][1])
		t := tiles.get(LODBlock, cx, cy)
		appendEdge(t.edges, e)
		stats.IntraEdgeCount++
	}
	stats.BucketDur = time.Since(start)
	return stats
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

// buildLowClarity 构造 z0/z1 全量低清层（D8）：容器盒（社区/包，带 tab 标签）+ 社区间聚合边。
// ELK 已把每对社区聚合成一条社区间边（buildLayoutGraph），故每对一条边。
func buildLowClarity(res *layout.Result, opts Options) *mapv1.LowClarityLayer {
	fileCount := map[string]int{}
	for _, b := range res.Blocks {
		fileCount[b.CommunityID]++
	}
	containers := &mapv1.ContainerColumns{}
	for _, c := range res.Communities {
		containers.Id = append(containers.Id, c.ID)
		containers.X = append(containers.X, c.Bounds.X)
		containers.Y = append(containers.Y, c.Bounds.Y)
		containers.W = append(containers.W, c.Bounds.W)
		containers.H = append(containers.H, c.Bounds.H)
		containers.Level = append(containers.Level, int32(layout.LevelCommunity))
		containers.Label = append(containers.Label, labelText(c.ID, c.PackageIDs, opts.MaxLabelChars))
		containers.NodeCount = append(containers.NodeCount, int32(c.NodeCount))
		containers.FileCount = append(containers.FileCount, int32(fileCount[c.ID]))
	}
	edges := &mapv1.EdgeColumns{}
	for i := range res.EdgeRoutes {
		e := &res.EdgeRoutes[i]
		if !e.CrossCommunity {
			continue
		}
		appendEdge(edges, e)
	}
	return &mapv1.LowClarityLayer{Containers: containers, Edges: edges}
}

// buildCommunityLabels 社区级标签（kind=0）：重要度=NodeCount，世界尺度贪心碰撞消解。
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
		appendLabel(set, c.x, c.y, c.text, c.importance, LODOverview, labelContainer)
	}
	return set
}

// placeCardLabels 文件卡片标签（kind=1）：重要度=SymbolCount，全局贪心碰撞消解后按锚点
// cell 投入 LOD 2 瓦片。返回已占用标签框，供边标签接续避让。
func placeCardLabels(res *layout.Result, opts Options, grid gridParams, tiles *tileSet) []layout.Rect {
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
		appendLabel(t.labels, c.x, c.y, c.text, c.importance, LODBlock, labelCard)
	}
	return placed
}

// placeEdgeLabels 边语义类标签（kind=2）：重要度=Weight，文本=semantic_class，布点于区内边折线
// 中点，与卡片标签共用 placed 集避免压字。MaxEdgeLabels 护栏防大图碰撞爆炸（成本意识）。
func placeEdgeLabels(res *layout.Result, opts Options, grid gridParams, tiles *tileSet, placed []layout.Rect) {
	type cand struct {
		x, y       float64
		text       string
		importance int
	}
	cands := make([]cand, 0, len(res.EdgeRoutes))
	for i := range res.EdgeRoutes {
		e := &res.EdgeRoutes[i]
		if e.CrossCommunity || e.SemanticClass == "" || len(e.Points) < 2 {
			continue
		}
		mx, my := polylineMidpoint(e.Points)
		cands = append(cands, cand{x: mx, y: my, text: e.SemanticClass, importance: e.Weight})
	}
	sort.SliceStable(cands, func(i, j int) bool {
		if cands[i].importance != cands[j].importance {
			return cands[i].importance > cands[j].importance
		}
		if cands[i].text != cands[j].text {
			return cands[i].text < cands[j].text
		}
		if cands[i].x != cands[j].x {
			return cands[i].x < cands[j].x
		}
		return cands[i].y < cands[j].y
	})
	count := 0
	for _, c := range cands {
		if count >= opts.MaxEdgeLabels {
			break
		}
		box := labelBox(c.x, c.y, c.text, opts)
		if overlapsAny(box, placed) {
			continue
		}
		placed = append(placed, box)
		count++
		cx, cy := grid.cellOf(c.x, c.y)
		t := tiles.get(LODBlock, cx, cy)
		appendLabel(t.labels, c.x, c.y, c.text, c.importance, LODBlock, labelEdge)
	}
}

func appendLabel(set *mapv1.LabelSet, x, y float64, text string, importance, minLod, kind int) {
	set.X = append(set.X, x)
	set.Y = append(set.Y, y)
	set.Text = append(set.Text, text)
	set.Importance = append(set.Importance, int32(importance))
	set.MinLod = append(set.MinLod, int32(minLod))
	set.Kind = append(set.Kind, int32(kind))
}

// polylineMidpoint 返回折线按弧长的中点（L 形折线也稳定居中），用于边标签布点。
func polylineMidpoint(points [][2]float64) (float64, float64) {
	if len(points) == 1 {
		return points[0][0], points[0][1]
	}
	total := 0.0
	for i := 1; i < len(points); i++ {
		total += math.Hypot(points[i][0]-points[i-1][0], points[i][1]-points[i-1][1])
	}
	if total == 0 {
		return points[0][0], points[0][1]
	}
	half := total / 2
	acc := 0.0
	for i := 1; i < len(points); i++ {
		seg := math.Hypot(points[i][0]-points[i-1][0], points[i][1]-points[i-1][1])
		if acc+seg >= half {
			t := 0.0
			if seg > 0 {
				t = (half - acc) / seg
			}
			return points[i-1][0] + t*(points[i][0]-points[i-1][0]),
				points[i-1][1] + t*(points[i][1]-points[i-1][1])
		}
		acc += seg
	}
	last := points[len(points)-1]
	return last[0], last[1]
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
