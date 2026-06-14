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
	territoryGridN     = 220 // 栅格分辨率（每轴格数）
	territoryChaikin   = 3   // Chaikin 平滑迭代次数（海岸线圆滑度）
	territoryCutoffMul = 2.6 // 海洋判定：距最近建筑 > 此倍中位建筑宽 → 海洋
)

// computeTerritories 返回 commID → 平滑边界环列表（世界坐标，每环 []point）。无建筑返回 nil。
func computeTerritories(buildingRects map[string]layout.Rect, commByFile map[string]string) map[string][][][2]float64 {
	if len(buildingRects) == 0 {
		return nil
	}
	type bpt struct {
		x, y float64
		comm string
	}
	// 收集建筑中心 + 社区（确定性按 fileID 排序）；同时求 bbox 与中位宽。
	files := make([]string, 0, len(buildingRects))
	for f := range buildingRects {
		files = append(files, f)
	}
	sort.Strings(files)
	pts := make([]bpt, 0, len(files))
	widths := make([]float64, 0, len(files))
	minX, minY := math.Inf(1), math.Inf(1)
	maxX, maxY := math.Inf(-1), math.Inf(-1)
	for _, f := range files {
		r := buildingRects[f]
		c := commByFile[f]
		if c == "" {
			continue
		}
		pts = append(pts, bpt{r.CenterX(), r.CenterY(), c})
		widths = append(widths, r.W)
		minX, minY = math.Min(minX, r.X), math.Min(minY, r.Y)
		maxX, maxY = math.Max(maxX, r.Right()), math.Max(maxY, r.Bottom())
	}
	if len(pts) == 0 || maxX <= minX || maxY <= minY {
		return nil
	}
	sort.Float64s(widths)
	medW := widths[len(widths)/2]
	cutoff := medW * territoryCutoffMul
	cutoff2 := cutoff * cutoff

	// 栅格 bbox 外扩 cutoff（让大陆四周有海洋、海岸线不被切）。
	minX -= cutoff
	minY -= cutoff
	maxX += cutoff
	maxY += cutoff
	N := territoryGridN
	gw := (maxX - minX) / float64(N)
	gh := (maxY - minY) / float64(N)
	if gw <= 0 || gh <= 0 {
		return nil
	}

	// 社区索引（确定性）。
	commIDs := make([]string, 0)
	commIdx := map[string]int{}
	for _, p := range pts {
		if _, ok := commIdx[p.comm]; !ok {
			commIdx[p.comm] = len(commIDs)
			commIDs = append(commIDs, p.comm)
		}
	}

	// 栅格归属：每格中心归最近建筑社区；超 cutoff = 海洋(-1)。O(N²·P) 暴力（读时缓存可接受）。
	cell := make([]int, N*N) // 行优先：cy*N+cx
	for gy := 0; gy < N; gy++ {
		cyW := minY + (float64(gy)+0.5)*gh
		for gx := 0; gx < N; gx++ {
			cxW := minX + (float64(gx)+0.5)*gw
			best, bestD := -1, cutoff2
			for k := range pts {
				dx := pts[k].x - cxW
				dy := pts[k].y - cyW
				d := dx*dx + dy*dy
				if d < bestD {
					bestD = d
					best = commIdx[pts[k].comm]
				}
			}
			cell[gy*N+gx] = best
		}
	}

	// 一趟收集每社区边界边（cell 与异社区/海洋/边界相邻的那条格线段）。
	// 角点编码 cid = cy*(N+1)+cx；边 = (min,max) 角点。
	commEdges := make(map[int]map[[2]int]bool, len(commIDs))
	addEdge := func(comm, a, b int) {
		if comm < 0 {
			return
		}
		if a > b {
			a, b = b, a
		}
		m := commEdges[comm]
		if m == nil {
			m = map[[2]int]bool{}
			commEdges[comm] = m
		}
		m[[2]int{a, b}] = true
	}
	corner := func(cx, cy int) int { return cy*(N+1) + cx }
	at := func(gx, gy int) int {
		if gx < 0 || gy < 0 || gx >= N || gy >= N {
			return -1
		}
		return cell[gy*N+gx]
	}
	for gy := 0; gy < N; gy++ {
		for gx := 0; gx < N; gx++ {
			c := cell[gy*N+gx]
			if c < 0 {
				continue
			}
			if at(gx+1, gy) != c { // 右边
				addEdge(c, corner(gx+1, gy), corner(gx+1, gy+1))
			}
			if at(gx-1, gy) != c { // 左边
				addEdge(c, corner(gx, gy), corner(gx, gy+1))
			}
			if at(gx, gy+1) != c { // 下边
				addEdge(c, corner(gx, gy+1), corner(gx+1, gy+1))
			}
			if at(gx, gy-1) != c { // 上边
				addEdge(c, corner(gx, gy), corner(gx+1, gy))
			}
		}
	}

	cornerWorld := func(cid int) [2]float64 {
		cx := cid % (N + 1)
		cy := cid / (N + 1)
		return [2]float64{minX + float64(cx)*gw, minY + float64(cy)*gh}
	}

	out := make(map[string][][][2]float64, len(commIDs))
	for ci, comm := range commIDs {
		edges := commEdges[ci]
		if len(edges) == 0 {
			continue
		}
		rings := chainEdges(edges)
		for _, ring := range rings {
			if len(ring) < 4 {
				continue
			}
			world := make([][2]float64, len(ring))
			for i, cid := range ring {
				world[i] = cornerWorld(cid)
			}
			world = chaikinClosed(world, territoryChaikin)
			out[comm] = append(out[comm], world)
		}
	}
	return out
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
	mark := func(a, b int) { if a > b { a, b = b, a }; used[[2]int{a, b}] = true }
	isUsed := func(a, b int) bool { if a > b { a, b = b, a }; return used[[2]int{a, b}] }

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
