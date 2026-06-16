package graph

import (
	"math"
	"sort"
	"strconv"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// map_router.go：文件内"街道网格"正交路由器（ADR 0023 关系层·符号级边捆绑）。
//
// 把 M3 干道思想（Gabriel 骨架 + Dijkstra 走廊 + 逐段流量累加 = bundling）下沉到符号级：
// 文件内房间已网格对齐（layeredLayout 整列对齐），在房间行带之间的"街道"(gap) 上架正交信道
// 格点；每条关系边沿格点跑 Dijkstra 路由、逐段累加流量 → 共享段自动合并成粗街道（路网观感），
// 而非每两点一条独立直线。节点恒在真实固化位置 → 全局视野下同时看清局部关系（不遮蔽、不跳出）。
//
// 这是此前用 click-to-trace + 跳出卡片绕过的「本项目独有最难点」，本切片正面解决。读时纯派生。

const (
	routerCoordEps  = 1e-3 // 段键规范化的世界单位精度
	routerColTol    = 0.25 // 列/行聚类容差（相对 cellW/cellH）
	defaultGapFracX = 0.45 // 单列文件无法测 gapX 时的兜底（相对 cellW，与 layeredOpts 一致）
	defaultGapFracY = 0.70 // 单行文件无法测 gapY 时的兜底（相对 cellH）
	filletFrac      = 0.35 // 拐点圆角每侧回切的入射段长比例（<0.5 防相邻拐点重叠）
	filletArcPts    = 3    // 每个拐点圆弧的采样点数
)

// latticeSeg 是被路由经过的一条信道段：累加流量 + 关系类型分桶 + 净方向（按规范端点序 a→b）。
type latticeSeg struct {
	a, b   [2]float64 // 规范端点（a 在前：先 X 后 Y 字典序小者）
	flow   int
	byRel  map[string]int
	netDir int  // 沿 a→b 的净流向（+ 表示多数边 a→b，- 表示多数 b→a）
	stub   bool // 卡片接入桩（房间边↔信道）：恒细；信道↔信道段=街道，按 flow 加宽
}

// fileRouter 文件内正交信道格点路由器（按单文件房间矩形构造）。
type fileRouter struct {
	xs, ys []float64 // 垂直/水平信道坐标（升序去重）
	nx, ny int
	cellW  float64
	// 邻接：仅含可通行边（水平恒通；垂直避让房间）。节点 = j*nx+i，坐标 (xs[i], ys[j])。
	adj      [][]int
	predMemo map[int][]int
	// 房间属性（端口/桩）。
	colIdx map[string]int     // roomID -> 列中心在 xs 的索引
	row    map[string]int     // roomID -> 行带索引（0..ny-2）
	topY   map[string]float64 // 房间上沿 / 下沿（桩端点）
	botY   map[string]float64
	cx     map[string]float64 // 路由列中心 X（= xs[colIdx]）
	roomCX map[string]float64 // 房间真实中心 X（符号徽章中心）
}

// newFileRouter 用单文件的房间矩形（layeredLayout 整列对齐产出）构造街道网格路由器。
// 房间 < 2 或无法成格返回 nil（调用方回退直线兜底）。
func newFileRouter(rects map[string]layout.Rect) *fileRouter {
	if len(rects) < 2 {
		return nil
	}
	// 收集房间（确定性按 id）。
	ids := make([]string, 0, len(rects))
	for id := range rects {
		ids = append(ids, id)
	}
	sort.Strings(ids)

	// 房间统一尺寸（layeredLayout 同 cellW/cellH）；取中位避离群。
	cellW := medianDim(rects, ids, true)
	cellH := medianDim(rects, ids, false)
	if cellW <= 0 || cellH <= 0 {
		return nil
	}

	// 列：按 X 左沿聚类（容差 routerColTol*cellW）。pitch = 相邻列左沿差。
	colXs := clusterCoords(rects, ids, true, cellW*routerColTol) // 升序的列左沿
	rowYs := clusterCoords(rects, ids, false, cellH*routerColTol)
	if len(colXs) == 0 || len(rowYs) == 0 {
		return nil
	}
	pitchX := cellW * (1 + defaultGapFracX)
	if len(colXs) >= 2 {
		pitchX = colXs[1] - colXs[0]
	}
	pitchY := cellH * (1 + defaultGapFracY)
	if len(rowYs) >= 2 {
		pitchY = rowYs[1] - rowYs[0]
	}
	gapX := pitchX - cellW
	if gapX < cellW*0.15 {
		gapX = cellW * 0.15
	}
	gapY := pitchY - cellH
	if gapY < cellH*0.15 {
		gapY = cellH * 0.15
	}
	x0 := colXs[0]
	y0 := rowYs[0]
	colOf := func(x float64) int { return int(math.Round((x - x0) / pitchX)) }
	rowOf := func(y float64) int { return int(math.Round((y - y0) / pitchY)) }

	maxCol, maxRow := 0, 0
	for _, id := range ids {
		r := rects[id]
		if c := colOf(r.X); c > maxCol {
			maxCol = c
		}
		if rr := rowOf(r.Y); rr > maxRow {
			maxRow = rr
		}
	}

	// 水平信道 ys：行带之间 gap 中线 + 顶/底留白线（rows+1 条，全在 gap 行）。
	rowTopY := func(r int) float64 { return y0 + float64(r)*pitchY }
	ys := make([]float64, 0, maxRow+2)
	ys = append(ys, rowTopY(0)-gapY/2) // 顶
	for r := 1; r <= maxRow; r++ {
		ys = append(ys, (rowTopY(r-1)+cellH+rowTopY(r))/2) // 行带 r-1 与 r 之间
	}
	ys = append(ys, rowTopY(maxRow)+cellH+gapY/2) // 底
	ny := len(ys)                                 // = maxRow+2；行带数 = ny-1 = maxRow+1

	// 垂直信道 xs：列中心 + 相邻列 gap 中心 + 左右留白（含空列中心，作清空降列）。
	colCenter := func(c int) float64 { return x0 + float64(c)*pitchX + cellW/2 }
	xset := make([]float64, 0, 2*maxCol+3)
	for c := 0; c <= maxCol; c++ {
		xset = append(xset, colCenter(c))
		if c < maxCol {
			xset = append(xset, colCenter(c)+pitchX/2) // 列间 gap 中心
		}
	}
	xset = append(xset, colCenter(0)-pitchX/2, colCenter(maxCol)+pitchX/2) // 左右留白
	xs := dedupSorted(xset, routerCoordEps)
	nx := len(xs)

	idxOfX := indexMap(xs, routerCoordEps)

	fr := &fileRouter{
		xs: xs, ys: ys, nx: nx, ny: ny, cellW: cellW,
		adj:      make([][]int, nx*ny),
		predMemo: map[int][]int{},
		colIdx:   make(map[string]int, len(ids)),
		row:      make(map[string]int, len(ids)),
		topY:     make(map[string]float64, len(ids)),
		botY:     make(map[string]float64, len(ids)),
		cx:       make(map[string]float64, len(ids)),
		roomCX:   make(map[string]float64, len(ids)),
	}

	// 房间占用：band(行带) × 列中心索引 → 该格垂直信道被房间阻断。
	blocked := make(map[[2]int]bool, len(ids)) // {bandIndex, xIndex}
	for _, id := range ids {
		r := rects[id]
		c := colOf(r.X)
		rr := rowOf(r.Y)
		cc := colCenter(c)
		xi, ok := idxOfX[roundKey(cc)]
		if !ok {
			continue
		}
		fr.colIdx[id] = xi
		fr.row[id] = rr
		fr.cx[id] = cc
		fr.roomCX[id] = r.CenterX()
		fr.topY[id] = r.Y
		fr.botY[id] = r.Bottom()
		blocked[[2]int{rr, xi}] = true // 行带 rr 的列 xi 被占
	}

	// 建邻接：水平边恒通；垂直边（band j = 行带 j，介于 ys[j]、ys[j+1]）仅当该列在该带未占。
	node := func(i, j int) int { return j*nx + i }
	for j := 0; j < ny; j++ {
		for i := 0; i < nx; i++ {
			if i+1 < nx { // 水平：信道行清空，恒通
				u, v := node(i, j), node(i+1, j)
				fr.adj[u] = append(fr.adj[u], v)
				fr.adj[v] = append(fr.adj[v], u)
			}
			if j+1 < ny { // 垂直：band j 避让房间
				if !blocked[[2]int{j, i}] {
					u, v := node(i, j), node(i, j+1)
					fr.adj[u] = append(fr.adj[u], v)
					fr.adj[v] = append(fr.adj[v], u)
				}
			}
		}
	}
	for i := range fr.adj {
		sort.Ints(fr.adj[i])
	}
	return fr
}

// route 把 src→dst 关系边沿街道网格路由成折线，并把每段累加进 segs（共享段 = bundling）。
// 返回折线（世界坐标）；不可达/缺端点返回 nil（调用方回退直线兜底）。rel = 关系类型。
func (fr *fileRouter) route(src, dst, rel string, segs map[[4]int64]*latticeSeg) [][2]float64 {
	bs, ok1 := fr.row[src]
	bd, ok2 := fr.row[dst]
	ci, ok3 := fr.colIdx[src]
	cj, ok4 := fr.colIdx[dst]
	if !ok1 || !ok2 || !ok3 || !ok4 {
		return nil
	}
	// 端口选择（见 03 设计）：前向源下出/目标上入；同带源上出/目标上入；反向源上出/目标下入。
	var srcUp, dstUp bool
	switch {
	case bd > bs: // 前向：callee 在下方行带
		srcUp, dstUp = false, true
	case bd == bs: // 同带：共用上信道横向汇流
		srcUp, dstUp = true, true
	default: // 反向：callee 在上方行带
		srcUp, dstUp = true, false
	}
	// 端口节点（信道 Y 索引）：上 = 行带 bs 的上信道 ys[bs]；下 = 下信道 ys[bs+1]。
	srcJ := portJ(bs, srcUp)
	dstJ := portJ(bd, dstUp)
	srcNode := srcJ*fr.nx + ci
	dstNode := dstJ*fr.nx + cj

	path := fr.dijkstra(srcNode, dstNode)
	if len(path) == 0 {
		return nil
	}

	// 折线 = 源符号中心 + 源桩接入点 + 路径节点坐标 + 目标桩接入点 + 目标符号中心。
	// 中心接入段也是同一套 RoadSegment：深缩放点击徽章时，路网必须从被选中的点亮起，而不是只在房间边缘亮。
	srcEdgeY := fr.botY[src]
	if srcUp {
		srcEdgeY = fr.topY[src]
	}
	dstEdgeY := fr.topY[dst]
	if !dstUp {
		dstEdgeY = fr.botY[dst]
	}
	srcCenterY := (fr.topY[src] + fr.botY[src]) / 2
	dstCenterY := (fr.topY[dst] + fr.botY[dst]) / 2
	poly := make([][2]float64, 0, len(path)+4)
	poly = append(poly, [2]float64{fr.roomCX[src], srcCenterY}, [2]float64{fr.cx[src], srcEdgeY})
	for _, n := range path {
		poly = append(poly, [2]float64{fr.xs[n%fr.nx], fr.ys[n/fr.nx]})
	}
	poly = append(poly, [2]float64{fr.cx[dst], dstEdgeY}, [2]float64{fr.roomCX[dst], dstCenterY})
	poly = dedupPoly(poly)
	if len(poly) < 2 {
		return nil
	}

	// 拐点圆角倒角（对齐设计图的圆角连线优雅度）：90° 尖角 → 小圆弧。在累加前对折线倒角——关键性质：
	// 每个拐点按**入射段长比例**回切，故任一共享段上的切点与来向无关 → 直线中段仍重合(bundling 保持)，
	// 只有转角弧按转向分叉。line-join:round 对 2 点细线无效，必须几何级（评审 P1 + 纠错）。
	poly = filletPolyline(poly, filletFrac, fr.cellW*0.6)
	// 逐段累加（共享段合并 → bundling）。首/末段 = 卡片接入桩（房间边↔信道），标 stub 供前端恒细；
	// 中间段 = 信道↔信道街道，按 flow 加宽（含竖向：自上而下调用链让纵向街道也成 trunk）。
	accumulatePolyWithStubDepth(segs, poly, rel, 2)
	return poly
}

// portJ 返回行带 b 的上/下水平信道在 ys 的索引（上 = b，下 = b+1）。
func portJ(b int, up bool) int {
	if up {
		return b
	}
	return b + 1
}

// dijkstra 单源最短路（边权 = 信道段欧氏长，正交格点即曼哈顿），O(V²)，确定性（同距取最小索引）。
// 按 src 缓存 pred。返回 src→dst 节点序；不可达 nil。
func (fr *fileRouter) dijkstra(src, dst int) []int {
	pred, ok := fr.predMemo[src]
	if !ok {
		pred = fr.runDijkstra(src)
		fr.predMemo[src] = pred
	}
	return reconstructPath(pred, src, dst)
}

func (fr *fileRouter) runDijkstra(src int) []int {
	n := len(fr.adj)
	dist := make([]float64, n)
	pred := make([]int, n)
	vis := make([]bool, n)
	for i := range dist {
		dist[i] = math.Inf(1)
		pred[i] = -1
	}
	if src < 0 || src >= n {
		return pred
	}
	dist[src] = 0
	for c := 0; c < n; c++ {
		u, best := -1, math.Inf(1)
		for i := 0; i < n; i++ {
			if !vis[i] && dist[i] < best {
				best, u = dist[i], i
			}
		}
		if u == -1 {
			break
		}
		vis[u] = true
		ux, uy := fr.xs[u%fr.nx], fr.ys[u/fr.nx]
		for _, v := range fr.adj[u] {
			vx, vy := fr.xs[v%fr.nx], fr.ys[v/fr.nx]
			w := math.Abs(vx-ux) + math.Abs(vy-uy)
			if nd := dist[u] + w; nd < dist[v] {
				dist[v], pred[v] = nd, u
			}
		}
	}
	return pred
}

func reconstructPath(pred []int, src, dst int) []int {
	if dst < 0 || dst >= len(pred) {
		return nil
	}
	if dst != src && pred[dst] == -1 {
		return nil
	}
	path := []int{}
	for at := dst; at != -1; at = pred[at] {
		path = append(path, at)
		if at == src {
			break
		}
	}
	for l, r := 0, len(path)-1; l < r; l, r = l+1, r-1 {
		path[l], path[r] = path[r], path[l]
	}
	if len(path) == 0 || path[0] != src {
		return nil
	}
	return path
}

func segmentKey(p, q [2]float64) ([4]int64, bool, bool) {
	pk, qk := quantize(p), quantize(q)
	if pk == qk {
		return [4]int64{}, false, false
	}
	forward := lessKey(pk, qk) // 规范方向：pk<qk 为前向
	a, b := pk, qk
	if !forward {
		a, b = qk, pk
	}
	return [4]int64{a[0], a[1], b[0], b[1]}, forward, true
}

// accumulateSeg 把折线一段累加进 segs（规范化端点序，方向计净）。isStub=卡片接入桩段。
func accumulateSeg(segs map[[4]int64]*latticeSeg, p, q [2]float64, rel string, isStub bool) {
	key, forward, ok := segmentKey(p, q)
	if !ok {
		return // 零长段
	}
	seg := segs[key]
	if seg == nil {
		seg = &latticeSeg{
			a:     [2]float64{float64(key[0]) * routerCoordEps, float64(key[1]) * routerCoordEps},
			b:     [2]float64{float64(key[2]) * routerCoordEps, float64(key[3]) * routerCoordEps},
			byRel: map[string]int{},
		}
		segs[key] = seg
	}
	seg.flow++
	seg.byRel[rel]++
	// stub 由几何决定（房间边 Y ≠ 信道 Y，同段对所有边一致），OR 累积稳。
	seg.stub = seg.stub || isStub
	if forward {
		seg.netDir++
	} else {
		seg.netDir--
	}
}

// buildBundleFeatures 把累加后的信道段（flow>0）emit 成 bundle 要素（常显路网）。scope=intra(文件内街道网格)
// 或 cross(跨文件沿 backbone 走廊)；idPrefix 用于要素 ID 去重（intra=fileID、cross=全局常量）。
// 几何按净方向定向（→ 显主导流向）；线宽 ∝ flow（widthTier）、色 = 主导 relType。确定性按段键排序。
func buildBundleFeatures(scope, idPrefix string, segs map[[4]int64]*latticeSeg, proj projection) []geoFeature {
	if len(segs) == 0 {
		return nil
	}
	keys := make([][4]int64, 0, len(segs))
	for k := range segs {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		for t := 0; t < 4; t++ {
			if keys[i][t] != keys[j][t] {
				return keys[i][t] < keys[j][t]
			}
		}
		return false
	})
	out := make([]geoFeature, 0, len(segs))
	for _, k := range keys {
		s := segs[k]
		a, b := s.a, s.b
		dir := 0
		if s.netDir > 0 {
			dir = 1
		} else if s.netDir < 0 {
			dir = -1
			a, b = b, a // 反向：几何翻转，使 → 指主导流向
		}
		// stub（卡片接入桩）恒细当"梯级"；信道街道段（含竖向调用链 trunk）按 flow 加宽。分流是"密网→路网"
		// 的关键（评审 P1 根因 + 纠错：竖段不等于桩——自上而下调用链让纵向街道也是 trunk，故按 stub 而非朝向分）。
		segmentID := segID(k)
		roadSegmentID := roadSegmentID(scope, idPrefix, k)
		out = append(out, geoFeature{
			Type: "Feature",
			ID:   roadSegmentID,
			Geometry: geoGeometry{Type: "LineString", Coordinates: [][]float64{
				proj.pt(a[0], a[1]), proj.pt(b[0], b[1]),
			}},
			Properties: map[string]any{
				"kind":          "bundle",
				"scope":         scope,
				"segmentId":     segmentID,
				"roadSegmentId": roadSegmentID,
				"flow":          s.flow,
				"widthTier":     weightTier(s.flow),
				"domRel":        dominantRel(s.byRel),
				"dir":           dir,
				"stub":          s.stub,
			},
		})
	}
	return out
}

// filletPolyline 把折线每个非共线拐点替换成圆角（二次贝塞尔逼近）。frac=每侧回切的入射段长比例，
// maxR=回切绝对上限（防短段过切）。回切量只依赖入射段本身 → 共享段切点一致、bundling 保持。
// 退化（<3 点 / 共线 / 零长）原样返回。确定性（frac/maxR 常量 + 顶点来自格点）。
func filletPolyline(poly [][2]float64, frac, maxR float64) [][2]float64 {
	if len(poly) < 3 {
		return poly
	}
	out := make([][2]float64, 0, len(poly)*2)
	out = append(out, poly[0])
	for i := 1; i+1 < len(poly); i++ {
		a, v, b := poly[i-1], poly[i], poly[i+1]
		la := math.Hypot(v[0]-a[0], v[1]-a[1])
		lb := math.Hypot(v[0]-b[0], v[1]-b[1])
		if la < 1e-9 || lb < 1e-9 || colinearPt(a, v, b) {
			out = append(out, v)
			continue
		}
		ra := math.Min(la*frac, maxR)
		rb := math.Min(lb*frac, maxR)
		pa := lerpToward(v, a, ra/la) // v 朝 a 回切 ra
		pb := lerpToward(v, b, rb/lb) // v 朝 b 回切 rb
		out = append(out, pa)
		for t := 1; t <= filletArcPts; t++ {
			f := float64(t) / float64(filletArcPts+1)
			out = append(out, quadBezier(pa, v, pb, f))
		}
		out = append(out, pb)
	}
	out = append(out, poly[len(poly)-1])
	return out
}

// colinearPt 判 a-v-b 是否近共线（叉积≈0，阈值相对段长）。
func colinearPt(a, v, b [2]float64) bool {
	cross := (v[0]-a[0])*(b[1]-a[1]) - (v[1]-a[1])*(b[0]-a[0])
	return math.Abs(cross) < 1e-6
}

// lerpToward 从 p 朝 q 走比例 f（0..1）的点。
func lerpToward(p, q [2]float64, f float64) [2]float64 {
	return [2]float64{p[0] + (q[0]-p[0])*f, p[1] + (q[1]-p[1])*f}
}

// quadBezier 二次贝塞尔 B(f)，控制点 ctrl（=原拐点）→ 平滑圆角。
func quadBezier(p0, ctrl, p1 [2]float64, f float64) [2]float64 {
	u := 1 - f
	return [2]float64{
		u*u*p0[0] + 2*u*f*ctrl[0] + f*f*p1[0],
		u*u*p0[1] + 2*u*f*ctrl[1] + f*f*p1[1],
	}
}

// accumulatePoly 把一条折线（世界坐标）逐段累加进 segs（共享段合并 = bundling）。
// stubEnds=true 时首/末段标 stub（恒细）；cross 走廊 fan 腿不标 stub（靠低 flow 自然变细）。
func accumulatePoly(segs map[[4]int64]*latticeSeg, poly [][2]float64, rel string, stubEnds bool) {
	stubDepth := 0
	if stubEnds {
		stubDepth = 1
	}
	accumulatePolyWithStubDepth(segs, poly, rel, stubDepth)
}

func accumulatePolyWithStubDepth(segs map[[4]int64]*latticeSeg, poly [][2]float64, rel string, stubDepth int) {
	segCount := len(poly) - 1
	for i := 0; i+1 < len(poly); i++ {
		isStub := stubDepth > 0 && (i < stubDepth || i >= segCount-stubDepth)
		accumulateSeg(segs, poly[i], poly[i+1], rel, isStub)
	}
}

// dominantRel 取出现最多的关系类型（tie 取字典序最小）。
func dominantRel(byRel map[string]int) string {
	best, bestN := "", -1
	for r, n := range byRel {
		if n > bestN || (n == bestN && r < best) {
			best, bestN = r, n
		}
	}
	return best
}

func segID(k [4]int64) string {
	return strconv.FormatInt(k[0], 10) + "_" + strconv.FormatInt(k[1], 10) + "_" +
		strconv.FormatInt(k[2], 10) + "_" + strconv.FormatInt(k[3], 10)
}

func roadSegmentID(scope, idPrefix string, k [4]int64) string {
	return "bundle:" + scope + ":" + idPrefix + ":" + segID(k)
}

func roadSegmentIDsForPolyline(scope, idPrefix string, poly [][2]float64) []string {
	if len(poly) < 2 {
		return nil
	}
	ids := make([]string, 0, len(poly)-1)
	seen := make(map[string]bool, len(poly)-1)
	for i := 0; i+1 < len(poly); i++ {
		key, _, ok := segmentKey(poly[i], poly[i+1])
		if !ok {
			continue
		}
		id := roadSegmentID(scope, idPrefix, key)
		if seen[id] {
			continue
		}
		seen[id] = true
		ids = append(ids, id)
	}
	return ids
}

// ── 几何/聚类小工具 ──────────────────────────────────────────────────────

func medianDim(rects map[string]layout.Rect, ids []string, width bool) float64 {
	vals := make([]float64, 0, len(ids))
	for _, id := range ids {
		r := rects[id]
		if width {
			vals = append(vals, r.W)
		} else {
			vals = append(vals, r.H)
		}
	}
	sort.Float64s(vals)
	if len(vals) == 0 {
		return 0
	}
	return vals[len(vals)/2]
}

// clusterCoords 把房间左沿(X)/上沿(Y)按容差聚类成升序去重坐标（列左沿 / 行上沿）。
func clusterCoords(rects map[string]layout.Rect, ids []string, useX bool, tol float64) []float64 {
	vals := make([]float64, 0, len(ids))
	for _, id := range ids {
		r := rects[id]
		if useX {
			vals = append(vals, r.X)
		} else {
			vals = append(vals, r.Y)
		}
	}
	sort.Float64s(vals)
	out := make([]float64, 0, len(vals))
	for _, v := range vals {
		if len(out) == 0 || v-out[len(out)-1] > tol {
			out = append(out, v)
		}
	}
	return out
}

// dedupSorted 排序去重（容差 eps）。
func dedupSorted(vals []float64, eps float64) []float64 {
	sort.Float64s(vals)
	out := make([]float64, 0, len(vals))
	for _, v := range vals {
		if len(out) == 0 || v-out[len(out)-1] > eps {
			out = append(out, v)
		}
	}
	return out
}

// indexMap 把已排序坐标建 量化键→索引 表（供端口列定位）。
func indexMap(xs []float64, eps float64) map[int64]int {
	_ = eps
	m := make(map[int64]int, len(xs))
	for i, x := range xs {
		m[roundKey(x)] = i
	}
	return m
}

func roundKey(v float64) int64       { return int64(math.Round(v / routerCoordEps)) }
func quantize(p [2]float64) [2]int64 { return [2]int64{roundKey(p[0]), roundKey(p[1])} }

func lessKey(a, b [2]int64) bool {
	if a[0] != b[0] {
		return a[0] < b[0]
	}
	return a[1] < b[1]
}

// dedupPoly 去掉折线相邻重复点（量化后）。
func dedupPoly(poly [][2]float64) [][2]float64 {
	out := poly[:0:0]
	var last [2]int64
	for i, p := range poly {
		k := quantize(p)
		if i == 0 || k != last {
			out = append(out, p)
			last = k
		}
	}
	return out
}
