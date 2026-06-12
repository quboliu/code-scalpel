// Package maptile 把后端固化的地图布局（pkg/graph/layout）物化成分发瓦片（ADR 0023 /
// 设计 D6/D8）。产物是 protobuf 列式载荷（proto/map/v1），存 PG bytea，前端解码近零
// 转换灌 deck.gl typed array。
//
// 产线分治、流式：
//   - LOD 0（城市轮廓）= 社区色块 + 干道，全量低清层随 manifest 永驻（D8），无瓦片。
//   - LOD 1（城区）= 社区地块按空间网格切瓦片。
//   - LOD 2（街区）= 文件街区 + 物化区内街道（逐文件级边正交 A* 避楼）+ 标签。
//
// 边按「文件级」聚合后再路由街道（D5：固化路径是文件级边），把符号级海量边坍缩到
// 文件对，控大图（redis 级百万边）成本。社区街道网格按需懒建并缓存。
package maptile

import (
	"fmt"
	"math"
	"path"
	"sort"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
	mapv1 "github.com/quboliu/code-scalpel/backend/proto/map/v1"
)

// LOD 常量。0 走 manifest 低清层，1/2 出瓦片。
const (
	LODOverview = 0 // 城市轮廓：社区 + 干道（manifest 永驻）
	LODDistrict = 1 // 城区：社区地块瓦片
	LODBlock    = 2 // 街区：文件街区 + 街道 + 标签瓦片
)

// 道路类型（与 proto RoadColumns.road_type 对齐）。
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
	// CollectStreets：是否回收物化街道（供「街道零穿楼」契约测试，生产关）。
	CollectStreets bool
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

// BuildOutput 是产线产物：manifest + 全套瓦片（+ 可选物化街道供契约测试）。
type BuildOutput struct {
	Manifest *mapv1.MapManifest
	Tiles    []*mapv1.MapTile
	Streets  []layout.MaterializedStreet
}

// EdgeIterator 流式遍历图边（避免把百万边整列驻内存）。
type EdgeIterator func(yield func(layout.Edge) error) error

// Build 物化瓦片。forEachEdge 流式提供图边（用于文件级街道物化）；可为 nil
// （则不产街道，仅地块/干道）。
func Build(in BuildInput, forEachEdge EdgeIterator) (*BuildOutput, error) {
	if in.Result == nil {
		return nil, fmt.Errorf("maptile: nil layout result")
	}
	opts := in.Opts.withDefaults()
	res := in.Result

	bounds := worldBounds(res)
	gridZ2 := newGridParams(bounds, opts.BaseCellSize, opts.MaxCellsPerAxis)
	gridZ1 := newGridParams(bounds, gridZ2.GetCellSize()*2, opts.MaxCellsPerAxis)

	trunkByID := make(map[string]layout.Trunk, len(res.Trunks))
	for _, t := range res.Trunks {
		trunkByID[t.ID] = t
	}

	tiles := newTileSet(in.ProjectID, in.LayoutVersion)

	// LOD 1：社区地块（城区）。
	for _, c := range res.Communities {
		if c.Bounds.W <= 0 || c.Bounds.H <= 0 {
			continue
		}
		cx, cy := gridZ1.cellOf(c.Bounds.CenterX(), c.Bounds.CenterY())
		t := tiles.get(LODDistrict, cx, cy)
		appendNode(t.nodes, c.ID, c.Bounds, int(layout.LevelCommunity), c.ID, 0, c.NodeCount)
	}

	// LOD 2：文件街区（街区）。
	for _, b := range res.Blocks {
		if b.Rect.W <= 0 || b.Rect.H <= 0 {
			continue
		}
		cx, cy := gridZ2.cellOf(b.Rect.CenterX(), b.Rect.CenterY())
		t := tiles.get(LODBlock, cx, cy)
		appendNode(t.nodes, b.FileID, b.Rect, int(layout.LevelFile), b.CommunityID, b.AreaTier, b.SymbolCount)
	}

	// 街道物化（LOD 2）：文件级边聚合后逐边正交 A* 避楼。
	var streets []layout.MaterializedStreet
	if forEachEdge != nil {
		s, err := materializeStreets(res, in.LayoutOpts, opts, trunkByID, gridZ2, tiles, forEachEdge)
		if err != nil {
			return nil, err
		}
		streets = s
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

	out := &BuildOutput{Manifest: manifest, Tiles: tiles.list()}
	if opts.CollectStreets {
		out.Streets = streets
	}
	return out, nil
}

// materializeStreets 把符号级边聚合到文件级边，逐边在所属社区街道网格上正交 A*
// 避楼，物化的街道/匝道段写入 LOD 2 瓦片。返回街道（供契约测试）。
func materializeStreets(
	res *layout.Result,
	layoutOpts layout.Options,
	opts Options,
	trunkByID map[string]layout.Trunk,
	grid gridParams,
	tiles *tileSet,
	forEachEdge EdgeIterator,
) ([]layout.MaterializedStreet, error) {
	// 节点 → 文件/社区/街区中心。
	blockByFile := make(map[string]layout.FileBlock, len(res.Blocks))
	for _, b := range res.Blocks {
		blockByFile[b.FileID] = b
	}
	commByFile := func(fileID string) string {
		if b, ok := blockByFile[fileID]; ok {
			return b.CommunityID
		}
		return ""
	}
	fileOfNode := func(id string) string {
		if n, ok := res.Nodes[id]; ok {
			return n.FileID
		}
		return ""
	}

	// 聚合到文件级边（去重 src-file→dst-file + 主导语义类），坍缩百万符号边。
	type filePair struct{ a, b string }
	pairClass := map[filePair]map[string]int{}
	if err := forEachEdge(func(e layout.Edge) error {
		sf := fileOfNode(e.SourceID)
		df := fileOfNode(e.TargetID)
		if sf == "" || df == "" || sf == df {
			return nil
		}
		key := filePair{sf, df}
		if pairClass[key] == nil {
			pairClass[key] = map[string]int{}
		}
		pairClass[key][layout.SemanticClass(e.Kind)]++
		return nil
	}); err != nil {
		return nil, err
	}

	// 确定性顺序。
	pairs := make([]filePair, 0, len(pairClass))
	for k := range pairClass {
		pairs = append(pairs, k)
	}
	sort.Slice(pairs, func(i, j int) bool {
		if pairs[i].a != pairs[j].a {
			return pairs[i].a < pairs[j].a
		}
		return pairs[i].b < pairs[j].b
	})

	// 按社区懒建街道网格（缓存复用）。
	blocksByComm := map[string][]layout.FileBlock{}
	for _, b := range res.Blocks {
		blocksByComm[b.CommunityID] = append(blocksByComm[b.CommunityID], b)
	}
	commByID := map[string]layout.Community{}
	for _, c := range res.Communities {
		commByID[c.ID] = c
	}
	gridCache := map[string]*layout.CommunityStreetGrid{}
	streetGrid := func(commID string) *layout.CommunityStreetGrid {
		if g, ok := gridCache[commID]; ok {
			return g
		}
		c := commByID[commID]
		g := layout.NewCommunityStreetGrid(c.Bounds, blocksByComm[commID], layoutOpts)
		gridCache[commID] = g
		return g
	}

	var streets []layout.MaterializedStreet
	addStreet := func(commID, fromFile, toFile, class string, poly layout.Polyline, roadType int) {
		bucketRoad(tiles, grid, poly, roadType, class)
		if opts.CollectStreets && roadType == roadStreet {
			streets = append(streets, layout.MaterializedStreet{
				CommunityID: commID,
				FromFile:    fromFile,
				ToFile:      toFile,
				Polyline:    poly,
			})
		}
	}

	for _, p := range pairs {
		sb, okA := blockByFile[p.a]
		db, okB := blockByFile[p.b]
		if !okA || !okB {
			continue
		}
		class := dominantClass(pairClass[p])
		ca, cb := commByFile(p.a), commByFile(p.b)
		srcC := [2]float64{sb.Rect.CenterX(), sb.Rect.CenterY()}
		dstC := [2]float64{db.Rect.CenterX(), db.Rect.CenterY()}

		if ca == cb {
			poly := streetGrid(ca).RouteStreet(srcC, dstC, p.a, p.b)
			addStreet(ca, p.a, p.b, class, poly, roadStreet)
			continue
		}
		// 跨区：街道(src→srcPort) + 街道(dstPort→dst)；干道由 manifest 低清层提供。
		id := ca + "|" + cb
		flip := false
		if cb < ca {
			id = cb + "|" + ca
			flip = true
		}
		trunk, ok := trunkByID[id]
		if !ok {
			// 无干道（理论上跨区边必聚合出干道），兜底两端各自连地块中心。
			poly := streetGrid(ca).RouteStreet(srcC, dstC, p.a, p.b)
			addStreet(ca, p.a, p.b, class, poly, roadStreet)
			continue
		}
		srcPort, dstPort := trunk.PortA, trunk.PortB
		if flip {
			srcPort, dstPort = trunk.PortB, trunk.PortA
		}
		polyA := streetGrid(ca).RouteStreet(srcC, srcPort, p.a, "")
		polyB := streetGrid(cb).RouteStreet(dstPort, dstC, "", p.b)
		addStreet(ca, p.a, "", class, polyA, roadStreet)
		addStreet(cb, "", p.b, class, polyB, roadStreet)
	}
	return streets, nil
}

// bucketRoad 把一条折线按其首点所在 cell 投入 LOD 2 瓦片的道路列。
func bucketRoad(tiles *tileSet, grid gridParams, poly layout.Polyline, roadType int, class string) {
	if len(poly.Points) < 2 {
		return
	}
	cx, cy := grid.cellOf(poly.Points[0][0], poly.Points[0][1])
	t := tiles.get(LODBlock, cx, cy)
	r := t.roads
	if len(r.Offset) == 0 {
		r.Offset = append(r.Offset, 0)
	}
	for _, pt := range poly.Points {
		r.Points = append(r.Points, pt[0], pt[1])
	}
	r.Offset = append(r.Offset, int32(len(r.Points)/2))
	r.Width = append(r.Width, 1)
	r.RoadType = append(r.RoadType, int32(roadType))
	r.CornerTier = append(r.CornerTier, int32(poly.CornerRadius))
	r.SemanticClass = append(r.SemanticClass, class)
}

func dominantClass(byClass map[string]int) string {
	best, bestN := "", -1
	for c, n := range byClass {
		if n > bestN || (n == bestN && c < best) {
			best, bestN = c, n
		}
	}
	return best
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
	for ti := range res.Trunks {
		t := &res.Trunks[ti]
		pts := make([]float64, 0, len(t.Geometry.Points)*2)
		for _, p := range t.Geometry.Points {
			pts = append(pts, p[0], p[1])
		}
		low.Trunks = append(low.Trunks, &mapv1.TrunkLine{
			Id:            t.ID,
			Points:        pts,
			Width:         t.Width,
			DominantClass: t.DominantClass,
			TotalFlow:     int32(t.TotalFlow),
			CornerRadius:  t.Geometry.CornerRadius,
			CommunityA:    t.CommunityA,
			CommunityB:    t.CommunityB,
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
