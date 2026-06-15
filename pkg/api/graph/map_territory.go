package graph

import (
	"math"
	"sort"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// map_territory.go：平滑有机色块（territory）—— 把社区从"矩形框"换成"大陆/国家"般的平滑色域
// （map-of-github / GMap 法，design 03-territory）。
//
// 复用现有调用图力导向地基（文件已固化坐标 + Louvain 社区），只换"区域怎么画"这一步：
//   ① 栅格化平面，每格归给"最近建筑所属社区"（最近邻 Voronoi）→ 各社区天然贴合、相邻处自然分界；
//   ② 距任何建筑过远的格 = 海洋（不归属）→ 大陆有海岸线、四周留白，像真地图；
//   ③ 提每社区边界（cell 边）→ 链成环 → Chaikin 圆滑成海岸线。
// 输出世界坐标平滑环，供 district 要素 emit MultiPolygon。纯读时、确定性（排序遍历、无随机）。

const (
	territoryGridN     = 340 // 栅格分辨率（每轴格数）—— 够细以把单个文件解析成省级子色块
	territoryChaikin   = 3   // Chaikin 平滑迭代次数（海岸线圆滑度）
	territoryCutoffMul = 2.6 // 海洋判定：距最近建筑 > 此倍中位建筑宽 → 海洋。调大 = 海岸线放开、相邻文件/包并成更大更饱满的岛（用户：1.8 太稀疏）
)

// territoryResult 同时含两级平滑色块：包(国，pkg→环组) + 文件(省，fileID→环组)。文件天然嵌在包内
// （一个包的地盘 = 其文件地盘之并）。
type territoryResult struct {
	pkg  map[string][][][2]float64
	file map[string][][][2]float64
}

// computeTerritories 一次栅格化产出两级 territory：每格归"最近建筑(文件)" → 文件子色块(省)；
// 按文件所属包聚合 → 包色块(国)。距任何建筑过远=海洋。无建筑返回空。确定性（排序遍历、无随机）。
func computeTerritories(buildingRects map[string]layout.Rect, pkgOfFile map[string]string) territoryResult {
	empty := territoryResult{pkg: map[string][][][2]float64{}, file: map[string][][][2]float64{}}
	if len(buildingRects) == 0 {
		return empty
	}
	// 收集建筑中心（确定性按 fileID 排序）；建文件/包索引；求 bbox 与中位宽。
	files := make([]string, 0, len(buildingRects))
	for f := range buildingRects {
		files = append(files, f)
	}
	sort.Strings(files)
	type bpt struct {
		x, y            float64 // 建筑中心（Voronoi 用）
		x0, y0, x1, y1  float64 // 建筑矩形（硬认领用：落矩形内的格子直接归该文件 → 省界包住矩形）
		fileIdx, pkgIdx int
	}
	pts := make([]bpt, 0, len(files))
	fileIDs := make([]string, 0, len(files))
	pkgIDs := make([]string, 0)
	pkgIdxMap := map[string]int{}
	widths := make([]float64, 0, len(files))
	minX, minY := math.Inf(1), math.Inf(1)
	maxX, maxY := math.Inf(-1), math.Inf(-1)
	for _, f := range files {
		r := buildingRects[f]
		pkg := pkgOfFile[f]
		if pkg == "" {
			pkg = "(root)"
		}
		pi, ok := pkgIdxMap[pkg]
		if !ok {
			pi = len(pkgIDs)
			pkgIdxMap[pkg] = pi
			pkgIDs = append(pkgIDs, pkg)
		}
		fi := len(fileIDs)
		fileIDs = append(fileIDs, f)
		pts = append(pts, bpt{r.CenterX(), r.CenterY(), r.X, r.Y, r.Right(), r.Bottom(), fi, pi})
		widths = append(widths, r.W)
		minX, minY = math.Min(minX, r.X), math.Min(minY, r.Y)
		maxX, maxY = math.Max(maxX, r.Right()), math.Max(maxY, r.Bottom())
	}
	if len(pts) == 0 || maxX <= minX || maxY <= minY {
		return empty
	}
	sort.Float64s(widths)
	cutoff := widths[len(widths)/2] * territoryCutoffMul
	cutoff2 := cutoff * cutoff
	minX -= cutoff
	minY -= cutoff
	maxX += cutoff
	maxY += cutoff
	N := territoryGridN
	gw := (maxX - minX) / float64(N)
	gh := (maxY - minY) / float64(N)
	if gw <= 0 || gh <= 0 {
		return empty
	}

	// 栅格归属：每格归最近建筑的**文件索引**（超 cutoff = 海洋 -1）。O(N²·P) 暴力（读时缓存可接受）。
	cellFile := make([]int, N*N)
	pkgOfFileIdx := func(fi int) int {
		if fi < 0 {
			return -1
		}
		return pts[fi].pkgIdx
	}
	for gy := 0; gy < N; gy++ {
		cyW := minY + (float64(gy)+0.5)*gh
		for gx := 0; gx < N; gx++ {
			cxW := minX + (float64(gx)+0.5)*gw
			// 硬认领：格子落在某文件建筑矩形内 → 直接归该文件（保证省界包住矩形，卡片不戳出海岸线）。
			claimed := -1
			for k := range pts {
				if cxW >= pts[k].x0 && cxW <= pts[k].x1 && cyW >= pts[k].y0 && cyW <= pts[k].y1 {
					claimed = pts[k].fileIdx
					break
				}
			}
			if claimed >= 0 {
				cellFile[gy*N+gx] = claimed
				continue
			}
			// 否则按最近建筑中心（Voronoi），超 cutoff = 海洋。
			best, bestD := -1, cutoff2
			for k := range pts {
				dx := pts[k].x - cxW
				dy := pts[k].y - cyW
				if d := dx*dx + dy*dy; d < bestD {
					bestD = d
					best = pts[k].fileIdx
				}
			}
			cellFile[gy*N+gx] = best
		}
	}

	corner := func(cx, cy int) int { return cy*(N+1) + cx }
	atFile := func(gx, gy int) int {
		if gx < 0 || gy < 0 || gx >= N || gy >= N {
			return -1
		}
		return cellFile[gy*N+gx]
	}
	addEdge := func(m map[int]map[[2]int]bool, key, a, b int) {
		if key < 0 {
			return
		}
		if a > b {
			a, b = b, a
		}
		e := m[key]
		if e == nil {
			e = map[[2]int]bool{}
			m[key] = e
		}
		e[[2]int{a, b}] = true
	}
	fileEdges := map[int]map[[2]int]bool{}
	pkgEdges := map[int]map[[2]int]bool{}
	// 一趟：cell 与异文件相邻 → 文件边界；与异包相邻 → 包边界。
	for gy := 0; gy < N; gy++ {
		for gx := 0; gx < N; gx++ {
			f := cellFile[gy*N+gx]
			if f < 0 {
				continue
			}
			p := pkgOfFileIdx(f)
			type side struct{ nx, ny, a1x, a1y, a2x, a2y int }
			sides := [4]side{
				{gx + 1, gy, gx + 1, gy, gx + 1, gy + 1}, // 右
				{gx - 1, gy, gx, gy, gx, gy + 1},         // 左
				{gx, gy + 1, gx, gy + 1, gx + 1, gy + 1}, // 下
				{gx, gy - 1, gx, gy, gx + 1, gy},         // 上
			}
			for _, s := range sides {
				nf := atFile(s.nx, s.ny)
				a, b := corner(s.a1x, s.a1y), corner(s.a2x, s.a2y)
				if nf != f {
					addEdge(fileEdges, f, a, b)
				}
				if pkgOfFileIdx(nf) != p {
					addEdge(pkgEdges, p, a, b)
				}
			}
		}
	}

	cornerWorld := func(cid int) [2]float64 {
		return [2]float64{minX + float64(cid%(N+1))*gw, minY + float64(cid/(N+1))*gh}
	}
	extract := func(edges map[int]map[[2]int]bool, ids []string) map[string][][][2]float64 {
		out := make(map[string][][][2]float64, len(edges))
		for idx, es := range edges {
			if len(es) == 0 {
				continue
			}
			for _, ring := range chainEdges(es) {
				if len(ring) < 4 {
					continue
				}
				world := make([][2]float64, len(ring))
				for i, cid := range ring {
					world[i] = cornerWorld(cid)
				}
				out[ids[idx]] = append(out[ids[idx]], chaikinClosed(world, territoryChaikin))
			}
		}
		return out
	}
	return territoryResult{pkg: extract(pkgEdges, pkgIDs), file: extract(fileEdges, fileIDs)}
}

// ringInteriorPoint 求环内部一个稳健的标签锚点（近似 pole of inaccessibility）：在 bbox 内撒点、
// 取**落在环内**且离边界最远者 → 保证标签落在色块**内部**（凹形也不跑出去/不压邻块）。无内部点退化用质心。
func ringInteriorPoint(ring [][2]float64) [2]float64 {
	minX, minY := math.Inf(1), math.Inf(1)
	maxX, maxY := math.Inf(-1), math.Inf(-1)
	for _, p := range ring {
		minX, minY = math.Min(minX, p[0]), math.Min(minY, p[1])
		maxX, maxY = math.Max(maxX, p[0]), math.Max(maxY, p[1])
	}
	const N = 18
	best := ringCentroid(ring)
	bestD := -1.0
	for i := 0; i < N; i++ {
		for j := 0; j < N; j++ {
			p := [2]float64{
				minX + (float64(i)+0.5)/N*(maxX-minX),
				minY + (float64(j)+0.5)/N*(maxY-minY),
			}
			if !pointInRing(p, ring) {
				continue
			}
			d := distPointToRing(p, ring)
			if d > bestD {
				bestD = d
				best = p
			}
		}
	}
	return best
}

func ringCentroid(ring [][2]float64) [2]float64 {
	var sx, sy float64
	for _, p := range ring {
		sx += p[0]
		sy += p[1]
	}
	n := float64(len(ring))
	if n == 0 {
		return [2]float64{0, 0}
	}
	return [2]float64{sx / n, sy / n}
}

// pointInRing 射线法判点是否在闭合环内。
func pointInRing(p [2]float64, ring [][2]float64) bool {
	in := false
	n := len(ring)
	for i, j := 0, n-1; i < n; j, i = i, i+1 {
		yi, yj := ring[i][1], ring[j][1]
		xi, xj := ring[i][0], ring[j][0]
		if (yi > p[1]) != (yj > p[1]) {
			xint := (xj-xi)*(p[1]-yi)/(yj-yi) + xi
			if p[0] < xint {
				in = !in
			}
		}
	}
	return in
}

// distPointToRing 点到环各边的最小距离。
func distPointToRing(p [2]float64, ring [][2]float64) float64 {
	best := math.Inf(1)
	n := len(ring)
	for i := 0; i < n; i++ {
		a := ring[i]
		b := ring[(i+1)%n]
		if d := distPointSeg(p, a, b); d < best {
			best = d
		}
	}
	return best
}

func distPointSeg(p, a, b [2]float64) float64 {
	dx, dy := b[0]-a[0], b[1]-a[1]
	l2 := dx*dx + dy*dy
	if l2 == 0 {
		return math.Hypot(p[0]-a[0], p[1]-a[1])
	}
	t := ((p[0]-a[0])*dx + (p[1]-a[1])*dy) / l2
	if t < 0 {
		t = 0
	} else if t > 1 {
		t = 1
	}
	return math.Hypot(p[0]-(a[0]+t*dx), p[1]-(a[1]+t*dy))
}

// ringWidthWorld 求环世界 bbox 宽度（标签水平排版，宽度决定能否容下文字）。
func ringWidthWorld(ring [][2]float64) float64 {
	minX, maxX := math.Inf(1), math.Inf(-1)
	for _, p := range ring {
		minX = math.Min(minX, p[0])
		maxX = math.Max(maxX, p[0])
	}
	if math.IsInf(minX, 1) {
		return 0
	}
	return maxX - minX
}

// labelMinZoom 求"该岛宽到能容下标签文字"的最小 MapLibre zoom：岛屏幕宽 >= 文字像素宽才显标签，
// 避免长包名横跨多个小色块（用户困惑根因）。岛够大→0（任意 zoom 都显）；岛小→需拉近才显。
// ringWorldW=岛世界宽，labelLen=标签字符数，projScale=世界→经纬度比例。
func labelMinZoom(ringWorldW float64, labelLen int, projScale float64) float64 {
	if ringWorldW <= 0 || labelLen <= 0 || projScale <= 0 {
		return 0
	}
	const charPx = 6.5  // ~12px 字号每字符像素宽（拉丁，估值）
	const safety = 1.15 // 留余量，文字不贴边
	degW := ringWorldW * projScale
	if degW <= 0 {
		return 0
	}
	// 岛屏幕宽 = degW * 512 * 2^z / 360 >= labelLen*charPx*safety
	need := float64(labelLen) * charPx * safety * 360 / (degW * 512)
	if need <= 1 {
		return 0
	}
	z := math.Log2(need)
	if z < 0 {
		z = 0
	}
	return math.Round(z*100) / 100
}

// ringArea 求环面积（鞋带公式，绝对值）—— 标签优先级（大岛优先显名）用。
func ringArea(ring [][2]float64) float64 {
	var s float64
	n := len(ring)
	for i := 0; i < n; i++ {
		j := (i + 1) % n
		s += ring[i][0]*ring[j][1] - ring[j][0]*ring[i][1]
	}
	return math.Abs(s) / 2
}

// chainEdges 把边集合链成闭环（角点序列，首≠尾）。确定性：起点取最小角点、按邻接最小走。
func chainEdges(edges map[[2]int]bool) [][]int {
	adj := map[int][]int{}
	for e := range edges {
		adj[e[0]] = append(adj[e[0]], e[1])
		adj[e[1]] = append(adj[e[1]], e[0])
	}
	for k := range adj {
		sort.Ints(adj[k])
	}
	used := map[[2]int]bool{}
	mark := func(a, b int) {
		if a > b {
			a, b = b, a
		}
		used[[2]int{a, b}] = true
	}
	isUsed := func(a, b int) bool {
		if a > b {
			a, b = b, a
		}
		return used[[2]int{a, b}]
	}

	// 确定性起点顺序。
	starts := make([]int, 0, len(adj))
	for k := range adj {
		starts = append(starts, k)
	}
	sort.Ints(starts)

	var rings [][]int
	for _, s := range starts {
		for {
			// 从 s 找一条未用边起一个环。
			next := -1
			for _, nb := range adj[s] {
				if !isUsed(s, nb) {
					next = nb
					break
				}
			}
			if next < 0 {
				break
			}
			ring := []int{s}
			cur, prev := s, -1
			for {
				// 选未用边的下一角点：优先非 prev、字典序最小。
				nx := -1
				for _, nb := range adj[cur] {
					if nb == prev {
						continue
					}
					if !isUsed(cur, nb) {
						nx = nb
						break
					}
				}
				if nx < 0 {
					// 回退：允许 prev（退化）。
					for _, nb := range adj[cur] {
						if !isUsed(cur, nb) {
							nx = nb
							break
						}
					}
				}
				if nx < 0 {
					break
				}
				mark(cur, nx)
				if nx == s {
					break // 闭合
				}
				ring = append(ring, nx)
				prev, cur = cur, nx
			}
			if len(ring) >= 3 {
				rings = append(rings, ring)
			}
		}
	}
	return rings
}

// chaikinClosed 对闭合环做 Chaikin 切角平滑（每边取 1/4、3/4 点），迭代 iters 次 → 圆滑海岸线。
func chaikinClosed(ring [][2]float64, iters int) [][2]float64 {
	for it := 0; it < iters; it++ {
		n := len(ring)
		if n < 3 {
			return ring
		}
		next := make([][2]float64, 0, n*2)
		for i := 0; i < n; i++ {
			p := ring[i]
			q := ring[(i+1)%n]
			next = append(next,
				[2]float64{0.75*p[0] + 0.25*q[0], 0.75*p[1] + 0.25*q[1]},
				[2]float64{0.25*p[0] + 0.75*q[0], 0.25*p[1] + 0.75*q[1]},
			)
		}
		ring = next
	}
	return ring
}
