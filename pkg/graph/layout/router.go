package layout

import (
	"container/heap"
	"log/slog"
	"math"
	"sort"
)

// maxGridCells 是单张路由网格的格子上限（成本护栏，D4「分辨率可配」）。
// 超限时自动粗化分辨率，保证大图（redis 级）A* 成本有界。
const maxGridCells = 200_000

// routeTrunks 在 cartogram 几何上铺社区间共享干道网络（D5）。
// 每对有跨区边的社区聚合成一条干道：粗细 ∝ 总流量，两端固定匝道口，
// 路径由网格 A*（建筑/其他社区地块为障碍）求出，8 方向量化 + 固定圆角。
// 按社区对分治，规模 O(社区²)，有界。
// 返回干道集合 + 兜底直连计数（fallback>0 表示有干道因网格走廊封死退化为
// 正交直连，是布局质量的可观测信号，调用方应写入 Stats 并告警）。
func routeTrunks(cart cartResult, aggregates []CommunityEdgeAggregate, opts Options) ([]Trunk, int) {
	if len(cart.Communities) < 2 {
		return nil, 0
	}
	commByID := map[string]Community{}
	for _, c := range cart.Communities {
		commByID[c.ID] = c
	}

	// 聚合每对社区的总流量 + 主导语义类。
	type pairAgg struct {
		total   int
		byClass map[string]int
	}
	pairs := map[[2]string]*pairAgg{}
	for _, a := range aggregates {
		if a.CommunityA == a.CommunityB || a.CommunityA == "" || a.CommunityB == "" {
			continue
		}
		key := [2]string{a.CommunityA, a.CommunityB}
		if key[1] < key[0] {
			key[0], key[1] = key[1], key[0]
		}
		p := pairs[key]
		if p == nil {
			p = &pairAgg{byClass: map[string]int{}}
			pairs[key] = p
		}
		p.total += a.Weight
		p.byClass[a.SemanticClass] += a.Weight
	}
	if len(pairs) == 0 {
		return nil, 0
	}

	// 世界 bbox（所有社区地块的外接）→ 一张路由网格，社区地块为障碍。
	g := newGridForCommunities(cart.Communities, opts)

	keys := make([][2]string, 0, len(pairs))
	for k := range pairs {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		if keys[i][0] != keys[j][0] {
			return keys[i][0] < keys[j][0]
		}
		return keys[i][1] < keys[j][1]
	})

	trunks := make([]Trunk, 0, len(keys))
	fallbackCount := 0
	maxFlow := 1
	for _, p := range pairs {
		if p.total > maxFlow {
			maxFlow = p.total
		}
	}

	for _, k := range keys {
		p := pairs[k]
		ca, okA := commByID[k[0]]
		cb, okB := commByID[k[1]]
		if !okA || !okB {
			continue
		}
		portA := borderPort(ca.Bounds, cb.Bounds.CenterX(), cb.Bounds.CenterY())
		portB := borderPort(cb.Bounds, ca.Bounds.CenterX(), ca.Bounds.CenterY())

		path := g.route(portA, portB, ca.Bounds, cb.Bounds, opts.TurnPenalty)
		if len(path) == 0 {
			// 兜底：障碍封死时退化为正交 L 直连匝道口（保持正交不变量，
			// 不再产出斜线）。fallback 计数累加，供 Stats 观测 + 告警。
			fallbackCount++
			path = orthogonalL(portA, portB).Points
		}
		poly := Polyline{Points: simplifyOrthogonal(path), CornerRadius: opts.CornerRadius}

		// 粗细 ∝ 流量（对数压缩，避免超大社区对碾压视觉）。
		width := 2 + 10*math.Log1p(float64(p.total))/math.Log1p(float64(maxFlow))

		trunks = append(trunks, Trunk{
			ID:            k[0] + "|" + k[1],
			CommunityA:    k[0],
			CommunityB:    k[1],
			Geometry:      poly,
			TotalFlow:     p.total,
			Width:         width,
			DominantClass: dominantClass(p.byClass),
			PortA:         portA,
			PortB:         portB,
		})
	}
	if fallbackCount > 0 {
		slog.Warn("layout: 干道路由退化为正交直连兜底",
			"fallback_count", fallbackCount,
			"trunk_total", len(trunks),
			"grid_res", g.res,
			"grid_cols", g.cols,
			"grid_rows", g.rows,
			"hint", "走廊窄于网格分辨率或被障碍封死，检查 CommunityMargin/GridResolution")
	}
	return trunks, fallbackCount
}

// BuildEdgeRoute 固化一条文件级边的三段式路径（D5），存分段引用而非整条折线。
//   - 区内边：单条街道段（src→dst 正交 L 路径）。
//   - 跨区边：街道段(src→该社区匝道口) + 干道引用 + 街道段(对端匝道口→dst)。
//
// 整条折线由 ComposeRoute 按需组装。本函数是纯确定性、O(1) 量级，S2 瓦片
// 产线按 LOD 物化时逐边调用（社区分治，不在 Compute 全量预算内）。
func BuildEdgeRoute(src, dst PositionedNode, class string, trunkByID map[string]Trunk) EdgeRoute {
	route := EdgeRoute{
		SourceID:      src.ID,
		TargetID:      dst.ID,
		SemanticClass: class,
	}
	if src.CommunityID == dst.CommunityID || src.CommunityID == "" || dst.CommunityID == "" {
		route.Segments = []RoadSegmentRef{{
			Kind:     SegStreet,
			Polyline: orthogonalL([2]float64{src.X, src.Y}, [2]float64{dst.X, dst.Y}),
		}}
		return route
	}
	route.CrossCommunity = true
	a, b := src.CommunityID, dst.CommunityID
	id := a + "|" + b
	flip := false
	if b < a {
		id = b + "|" + a
		flip = true
	}
	trunk, ok := trunkByID[id]
	if !ok {
		// 无干道（理论上跨区边必有聚合），兜底直连。
		route.Segments = []RoadSegmentRef{{
			Kind:     SegStreet,
			Polyline: orthogonalL([2]float64{src.X, src.Y}, [2]float64{dst.X, dst.Y}),
		}}
		return route
	}
	srcPort, dstPort := trunk.PortA, trunk.PortB
	if flip {
		srcPort, dstPort = trunk.PortB, trunk.PortA
	}
	route.Segments = []RoadSegmentRef{
		{Kind: SegStreet, Polyline: orthogonalL([2]float64{src.X, src.Y}, srcPort)},
		{Kind: SegRamp, Polyline: Polyline{Points: [][2]float64{srcPort}}},
		{Kind: SegTrunk, TrunkID: trunk.ID},
		{Kind: SegRamp, Polyline: Polyline{Points: [][2]float64{dstPort}}},
		{Kind: SegStreet, Polyline: orthogonalL(dstPort, [2]float64{dst.X, dst.Y})},
	}
	return route
}

// ComposeRoute 把分段引用组装成一条完整折线（解析干道引用）。
func ComposeRoute(route EdgeRoute, trunkByID map[string]Trunk) Polyline {
	pts := make([][2]float64, 0, 8)
	radius := 0.0
	appendPts := func(p [][2]float64) {
		for _, pt := range p {
			if len(pts) > 0 && pts[len(pts)-1] == pt {
				continue // 去重接缝
			}
			pts = append(pts, pt)
		}
	}
	for _, seg := range route.Segments {
		switch seg.Kind {
		case SegTrunk:
			if t, ok := trunkByID[seg.TrunkID]; ok {
				geo := t.Geometry
				// 干道几何按需对齐 src→dst 方向：若 route 的上一点更接近 PortB，反向。
				if len(pts) > 0 && dist(pts[len(pts)-1], t.PortB) < dist(pts[len(pts)-1], t.PortA) {
					appendPts(reversePoints(geo.Points))
				} else {
					appendPts(geo.Points)
				}
				if geo.CornerRadius > radius {
					radius = geo.CornerRadius
				}
			}
		default:
			appendPts(seg.Polyline.Points)
			if seg.Polyline.CornerRadius > radius {
				radius = seg.Polyline.CornerRadius
			}
		}
	}
	return Polyline{Points: simplifyOrthogonal(pts), CornerRadius: radius}
}

// orthogonalL 返回 a→b 的正交 L 形折线（先水平后竖直），8 方向量化的子集。
func orthogonalL(a, b [2]float64) Polyline {
	if a[0] == b[0] || a[1] == b[1] {
		return Polyline{Points: [][2]float64{a, b}}
	}
	corner := [2]float64{b[0], a[1]}
	return Polyline{Points: [][2]float64{a, corner, b}}
}

func reversePoints(p [][2]float64) [][2]float64 {
	out := make([][2]float64, len(p))
	for i := range p {
		out[len(p)-1-i] = p[i]
	}
	return out
}

func dist(a, b [2]float64) float64 {
	dx, dy := a[0]-b[0], a[1]-b[1]
	return math.Hypot(dx, dy)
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

// borderPort 返回 rect 边界上朝向 (tx,ty) 的固定匝道口：从中心向目标方向
// 的射线与矩形边的交点。确定性。
func borderPort(rect Rect, tx, ty float64) [2]float64 {
	cx, cy := rect.CenterX(), rect.CenterY()
	dx, dy := tx-cx, ty-cy
	if dx == 0 && dy == 0 {
		return [2]float64{cx, rect.Y}
	}
	hw, hh := rect.W/2, rect.H/2
	// 按方向选择交于左右边还是上下边。
	tCandidate := math.Inf(1)
	if dx != 0 {
		tx0 := hw / math.Abs(dx)
		if tx0 < tCandidate {
			tCandidate = tx0
		}
	}
	if dy != 0 {
		ty0 := hh / math.Abs(dy)
		if ty0 < tCandidate {
			tCandidate = ty0
		}
	}
	return [2]float64{cx + dx*tCandidate, cy + dy*tCandidate}
}

// routingGrid 是正交 A* 的网格。blocked 表示该格被建筑/社区地块占据不可走。
type routingGrid struct {
	originX, originY float64
	res              float64
	cols, rows       int
	blocked          []bool
}

func newGridForCommunities(communities []Community, opts Options) *routingGrid {
	bbox := Rect{X: math.Inf(1), Y: math.Inf(1)}
	maxR, maxB := math.Inf(-1), math.Inf(-1)
	for _, c := range communities {
		bbox.X = math.Min(bbox.X, c.Bounds.X)
		bbox.Y = math.Min(bbox.Y, c.Bounds.Y)
		maxR = math.Max(maxR, c.Bounds.Right())
		maxB = math.Max(maxB, c.Bounds.Bottom())
	}
	margin := opts.CommunityMargin
	bbox.X -= margin
	bbox.Y -= margin
	bbox.W = (maxR - bbox.X) + margin
	bbox.H = (maxB - bbox.Y) + margin

	// 走廊保障（D4 根本解）：社区间走廊宽度 = CommunityMargin，网格分辨率上限
	// 必须 ≤ 走廊/3，否则走廊无连续可走格 → A* 全 nil → 兜底直连斜线（问题一）。
	// maxGridCells 护栏只能在「不破坏走廊拓扑」前提下粗化，绝不越过该上限。
	corridor := opts.CommunityMargin
	g := newGrid(bbox, opts.GridResolution, corridor)
	// 障碍：社区地块。正向内缩半格（inset>0=收缩），抵消 worldToCell 取整把
	// 边界向外吞掉半格的效应，使障碍≈精确边界、走廊不被额外吃窄；同时端点社区
	// 内部格子由 route 的 allow() 临时解禁，匝道口仍可进出。
	for _, c := range communities {
		g.blockRect(c.Bounds, g.res/2)
	}
	return g
}

// newGrid 建网格。corridor>0 时按「走廊/3」钉死分辨率上限：成本护栏
// （maxGridCells）只能在不超过该上限的范围内粗化，宁可多占格子也不破坏走廊
// 连通性（问题一根因）。corridor<=0 退化为旧行为（无走廊约束）。
func newGrid(bbox Rect, res, corridor float64) *routingGrid {
	g, _ := newGridCapped(bbox, res, corridor, false)
	return g
}

// newGridCapped 同 newGrid，但 hardCap=true 时在「走廊上限内粗化后仍超 maxGridCells」
// 时继续放大分辨率（越过走廊上限），保证单张网格规模有界（设计 D 大社区街道网格
// 粗化）。代价是走廊可能被吞窄 → 该社区部分街道退化为兜底正交折线；仅用于街道网格
// （大社区成本必须有界），不用于干道网格（干道走廊拓扑不能破，问题一根因）。
// 返回是否触发了越过走廊上限的硬粗化（供可观测计数）。
func newGridCapped(bbox Rect, res, corridor float64, hardCap bool) (*routingGrid, bool) {
	if res <= 0 {
		res = 64
	}
	resCap := math.Inf(1)
	if corridor > 0 {
		resCap = corridor / 3
		if res > resCap {
			res = resCap
		}
	}
	cols := int(math.Ceil(bbox.W/res)) + 1
	rows := int(math.Ceil(bbox.H/res)) + 1
	// 成本护栏：格子超限则粗化分辨率——但不得越过走廊上限（resCap）破坏拓扑。
	for cols*rows > maxGridCells && res*1.5 <= resCap {
		res *= 1.5
		cols = int(math.Ceil(bbox.W/res)) + 1
		rows = int(math.Ceil(bbox.H/res)) + 1
	}
	coarsened := false
	// 硬护栏（仅街道网格）：走廊上限内仍超限，则越过走廊上限继续粗化，规模有界优先。
	for hardCap && cols*rows > maxGridCells {
		res *= 1.5
		cols = int(math.Ceil(bbox.W/res)) + 1
		rows = int(math.Ceil(bbox.H/res)) + 1
		coarsened = true
	}
	if cols < 1 {
		cols = 1
	}
	if rows < 1 {
		rows = 1
	}
	return &routingGrid{
		originX: bbox.X,
		originY: bbox.Y,
		res:     res,
		cols:    cols,
		rows:    rows,
		blocked: make([]bool, cols*rows),
	}, coarsened
}

func (g *routingGrid) idx(cx, cy int) int { return cy*g.cols + cx }

func (g *routingGrid) inBounds(cx, cy int) bool {
	return cx >= 0 && cx < g.cols && cy >= 0 && cy < g.rows
}

func (g *routingGrid) worldToCell(x, y float64) (int, int) {
	cx := int(math.Round((x - g.originX) / g.res))
	cy := int(math.Round((y - g.originY) / g.res))
	return clampInt(cx, 0, g.cols-1), clampInt(cy, 0, g.rows-1)
}

func (g *routingGrid) cellToWorld(cx, cy int) [2]float64 {
	return [2]float64{g.originX + float64(cx)*g.res, g.originY + float64(cy)*g.res}
}

// blockRect 标记 rect（按 inset 收缩，inset<0 表示外扩）覆盖的格子为障碍。
func (g *routingGrid) blockRect(rect Rect, inset float64) {
	r := Rect{X: rect.X + inset, Y: rect.Y + inset, W: rect.W - 2*inset, H: rect.H - 2*inset}
	x0, y0 := g.worldToCell(r.X, r.Y)
	x1, y1 := g.worldToCell(r.Right(), r.Bottom())
	for cy := y0; cy <= y1; cy++ {
		for cx := x0; cx <= x1; cx++ {
			if g.inBounds(cx, cy) {
				g.blocked[g.idx(cx, cy)] = true
			}
		}
	}
}

// route 求 from→to 的正交 A* 路径（世界坐标折线）。turnPenalty 惩罚转弯。
// allowA/allowB 为两端社区地块——其内部格子临时解禁，让匝道口可进出。
// route 的 maxExpansions<=0 表示不限探索数（干道网格用）；>0 时单对 A* 探索数
// 超限即放弃（返回 nil），由调用方回退廉价正交折线，封死单对成本（设计 C）。
func (g *routingGrid) route(from, to [2]float64, allowA, allowB Rect, turnPenalty float64) [][2]float64 {
	return g.routeCapped(from, to, allowA, allowB, turnPenalty, 0)
}

func (g *routingGrid) routeCapped(from, to [2]float64, allowA, allowB Rect, turnPenalty float64, maxExpansions int) [][2]float64 {
	sx, sy := g.worldToCell(from[0], from[1])
	tx, ty := g.worldToCell(to[0], to[1])

	allow := func(cx, cy int) bool {
		w := g.cellToWorld(cx, cy)
		return pointInRect(w[0], w[1], allowA) || pointInRect(w[0], w[1], allowB)
	}
	passable := func(cx, cy int) bool {
		if !g.inBounds(cx, cy) {
			return false
		}
		if g.blocked[g.idx(cx, cy)] {
			return allow(cx, cy)
		}
		return true
	}

	cells := orthogonalAStar(g, sx, sy, tx, ty, turnPenalty, passable, maxExpansions)
	if cells == nil {
		return nil
	}
	out := make([][2]float64, 0, len(cells)+2)
	out = append(out, from)
	for _, c := range cells {
		out = append(out, g.cellToWorld(c[0], c[1]))
	}
	out = append(out, to)
	// 端口（社区边界上的精确匝道口）通常不落在网格格心，from→首格 / 末格→to
	// 的接缝会是斜线。orthogonalizePath 在任何斜线接缝处插入 L 拐点，保证整条
	// 折线严格正交（问题一正交不变量的根本保证）。
	return orthogonalizePath(out)
}

// orthogonalizePath 把任意折线整形为正交折线：相邻两点若既不共 x 也不共 y，
// 在其间插入一个 L 拐点（沿 cur.x、prev.y）。确定性，幂等于已正交输入。
func orthogonalizePath(pts [][2]float64) [][2]float64 {
	if len(pts) < 2 {
		return pts
	}
	out := make([][2]float64, 0, len(pts)+2)
	out = append(out, pts[0])
	for i := 1; i < len(pts); i++ {
		prev := out[len(out)-1]
		cur := pts[i]
		if prev[0] != cur[0] && prev[1] != cur[1] {
			out = append(out, [2]float64{cur[0], prev[1]})
		}
		out = append(out, cur)
	}
	return out
}

// astarNode 是优先队列条目，状态含进入方向以支持转弯惩罚。
type astarNode struct {
	cx, cy int
	dir    int // 0 none, 1 +x, 2 -x, 3 +y, 4 -y
	f      float64
	index  int
}

type astarPQ []*astarNode

func (pq astarPQ) Len() int           { return len(pq) }
func (pq astarPQ) Less(i, j int) bool { return pq[i].f < pq[j].f }
func (pq astarPQ) Swap(i, j int)      { pq[i], pq[j] = pq[j], pq[i]; pq[i].index = i; pq[j].index = j }
func (pq *astarPQ) Push(x any)        { n := x.(*astarNode); n.index = len(*pq); *pq = append(*pq, n) }
func (pq *astarPQ) Pop() any {
	old := *pq
	n := len(old)
	item := old[n-1]
	old[n-1] = nil
	*pq = old[:n-1]
	return item
}

var dirSteps = [5][2]int{{0, 0}, {1, 0}, {-1, 0}, {0, 1}, {0, -1}}

// astarState 是 A* 状态键：cell 线性下标 c + 进入方向 d。
type astarState struct {
	c, d int
}

// orthogonalAStar 求 4 连通 + 转弯惩罚的最短路。返回不含端点重复的格子序列。
func orthogonalAStar(g *routingGrid, sx, sy, tx, ty int, turnPenalty float64, passable func(int, int) bool, maxExpansions int) [][2]int {
	if !passable(sx, sy) || !passable(tx, ty) {
		return nil
	}
	expansions := 0
	gScore := map[astarState]float64{}
	cameFrom := map[astarState]astarState{}
	start := astarState{c: sy*g.cols + sx, d: 0}
	gScore[start] = 0
	h := func(cx, cy int) float64 {
		return float64(absInt(cx-tx)+absInt(cy-ty)) * g.res
	}
	pq := &astarPQ{}
	heap.Init(pq)
	heap.Push(pq, &astarNode{cx: sx, cy: sy, dir: 0, f: h(sx, sy)})

	for pq.Len() > 0 {
		if maxExpansions > 0 {
			expansions++
			if expansions > maxExpansions {
				return nil // 探索超预算：放弃精确路由，调用方回退正交折线（设计 C）。
			}
		}
		cur := heap.Pop(pq).(*astarNode)
		curKey := astarState{c: cur.cy*g.cols + cur.cx, d: cur.dir}
		if cur.cx == tx && cur.cy == ty {
			return reconstruct(g, cameFrom, curKey, sx, sy)
		}
		curG := gScore[curKey]
		for d := 1; d <= 4; d++ {
			nx, ny := cur.cx+dirSteps[d][0], cur.cy+dirSteps[d][1]
			if !passable(nx, ny) {
				continue
			}
			step := g.res
			if cur.dir != 0 && cur.dir != d {
				step += turnPenalty * g.res
			}
			nKey := astarState{c: ny*g.cols + nx, d: d}
			tentative := curG + step
			if old, ok := gScore[nKey]; ok && tentative >= old {
				continue
			}
			gScore[nKey] = tentative
			cameFrom[nKey] = curKey
			heap.Push(pq, &astarNode{cx: nx, cy: ny, dir: d, f: tentative + h(nx, ny)})
		}
	}
	return nil
}

func reconstruct(g *routingGrid, cameFrom map[astarState]astarState, end astarState, sx, sy int) [][2]int {
	path := [][2]int{}
	cur := end
	startCell := sy*g.cols + sx
	for {
		cx := cur.c % g.cols
		cy := cur.c / g.cols
		path = append(path, [2]int{cx, cy})
		if cur.c == startCell && cur.d == 0 {
			break
		}
		prev, ok := cameFrom[cur]
		if !ok {
			break
		}
		cur = prev
	}
	// 反转
	for i, j := 0, len(path)-1; i < j; i, j = i+1, j-1 {
		path[i], path[j] = path[j], path[i]
	}
	return path
}

// simplifyOrthogonal 合并共线点 + 量化到 8 方向（正交路径本就是 4 方向，
// 此处去除冗余中间点，保留拐点）。
func simplifyOrthogonal(pts [][2]float64) [][2]float64 {
	if len(pts) <= 2 {
		return pts
	}
	out := make([][2]float64, 0, len(pts))
	out = append(out, pts[0])
	for i := 1; i < len(pts)-1; i++ {
		prev := out[len(out)-1]
		cur := pts[i]
		next := pts[i+1]
		if collinear(prev, cur, next) {
			continue
		}
		out = append(out, cur)
	}
	out = append(out, pts[len(pts)-1])
	return out
}

func collinear(a, b, c [2]float64) bool {
	cross := (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0])
	return math.Abs(cross) < 1e-6
}

func pointInRect(x, y float64, r Rect) bool {
	return x >= r.X && x <= r.Right() && y >= r.Y && y <= r.Bottom()
}

func clampInt(v, lo, hi int) int {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

func absInt(v int) int {
	if v < 0 {
		return -v
	}
	return v
}
