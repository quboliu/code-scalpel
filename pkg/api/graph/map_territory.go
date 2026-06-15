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
	territoryGridN     = 340 // 粗网格（每轴格数）：定"文件归属"（每格归最近建筑/文件，超 cutoff=海洋）
	territoryFineK     = 4   // 细化倍数：细网格=粗×K，符号在细网格上分；文件/包沿用粗格上采样 → 同一张网格、精确嵌套
	territoryChaikin   = 2   // 四级环统一 Chaikin 迭代（必须同档，否则共享边两侧曲线不重合 → 缝）
	territoryCutoffMul = 2.6 // 海洋判定：距最近建筑 > 此倍中位建筑宽 → 海洋（块间留海，相邻块共享边无缝）
	sharedSimplifyMul  = 0.6 // 共享简化容差 = 此倍细格宽（两侧丢同一批点 → 无缝；勿过大致小块塌没）
)

// territoryResult：四级平滑色块，**全部由同一张细网格派生** → 子块拼起来精确等于父块（无缝嵌套，无露底缝）。
//
//	包(pkg) ⊇ 文件(file) ⊇ 符号(symbol)；容器(container,类/结构体) = 其成员符号之并（嵌在文件内）。
type territoryResult struct {
	pkg       map[string][][][2]float64
	file      map[string][][][2]float64
	container map[string][][][2]float64
	symbol    map[string][][][2]float64
}

// computeTerritories 单网格统一派生四级色块。**关键**：粗网格定文件归属；细网格(粗×K)在每文件内定符号归属
// （文件/包沿用粗格上采样）→ 符号/文件/包/容器边界全在同一张细网格上、共用角点 + 同档 Chaikin → 子块并集
// **精确等于**父块、严丝合缝。symRectsByFile/groupOfByFile = 每文件的符号种子矩形 + 符号→组("C:容器"/"G:kind")。
// 确定性（排序遍历、无随机）。
func computeTerritories(buildingRects map[string]layout.Rect, pkgOfFile map[string]string,
	symRectsByFile map[string]map[string]layout.Rect, groupOfByFile map[string]map[string]string) territoryResult {
	empty := territoryResult{pkg: map[string][][][2]float64{}, file: map[string][][][2]float64{}, container: map[string][][][2]float64{}, symbol: map[string][][][2]float64{}}
	if len(buildingRects) == 0 {
		return empty
	}
	files := make([]string, 0, len(buildingRects))
	for f := range buildingRects {
		files = append(files, f)
	}
	sort.Strings(files)
	type frect struct {
		x, y, x0, y0, x1, y1 float64
		pkgIdx               int
	}
	frects := make([]frect, 0, len(files))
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
		fileIDs = append(fileIDs, f)
		frects = append(frects, frect{r.CenterX(), r.CenterY(), r.X, r.Y, r.Right(), r.Bottom(), pi})
		widths = append(widths, r.W)
		minX, minY = math.Min(minX, r.X), math.Min(minY, r.Y)
		maxX, maxY = math.Max(maxX, r.Right()), math.Max(maxY, r.Bottom())
	}
	if len(frects) == 0 || maxX <= minX || maxY <= minY {
		return empty
	}
	sort.Float64s(widths)
	cutoff := widths[len(widths)/2] * territoryCutoffMul
	cutoff2 := cutoff * cutoff
	minX -= cutoff
	minY -= cutoff
	maxX += cutoff
	maxY += cutoff

	// 全局符号索引：每符号 rect/center + 所属文件/包/容器；每文件的符号下标（细格内限定搜索）。
	type symPt struct {
		x, y, x0, y0, x1, y1 float64
		contIdx              int
	}
	syms := make([]symPt, 0)
	symIDs := make([]string, 0)
	contIDs := make([]string, 0)
	contIdxMap := map[string]int{}
	perFile := make([][]int, len(fileIDs))
	for fi, f := range fileIDs {
		sr := symRectsByFile[f]
		if len(sr) == 0 {
			continue
		}
		ids := make([]string, 0, len(sr))
		for id := range sr {
			ids = append(ids, id)
		}
		sort.Strings(ids)
		grp := groupOfByFile[f]
		for _, id := range ids {
			r := sr[id]
			ci := -1
			if g := grp[id]; len(g) > 2 && g[0] == 'C' && g[1] == ':' {
				cidName := g[2:] // 容器区按容器符号 id（全局唯一）
				k, ok := contIdxMap[cidName]
				if !ok {
					k = len(contIDs)
					contIdxMap[cidName] = k
					contIDs = append(contIDs, cidName)
				}
				ci = k
			}
			perFile[fi] = append(perFile[fi], len(syms))
			symIDs = append(symIDs, id)
			syms = append(syms, symPt{r.CenterX(), r.CenterY(), r.X, r.Y, r.Right(), r.Bottom(), ci})
		}
	}

	// 粗网格：cell→file（rect-claim + 最近中心，超 cutoff=-1 海洋）。
	NC := territoryGridN
	cgw := (maxX - minX) / float64(NC)
	cgh := (maxY - minY) / float64(NC)
	if cgw <= 0 || cgh <= 0 {
		return empty
	}
	coarseFile := make([]int, NC*NC)
	for gy := 0; gy < NC; gy++ {
		cy := minY + (float64(gy)+0.5)*cgh
		for gx := 0; gx < NC; gx++ {
			cx := minX + (float64(gx)+0.5)*cgw
			claimed := -1
			for k := range frects {
				if cx >= frects[k].x0 && cx <= frects[k].x1 && cy >= frects[k].y0 && cy <= frects[k].y1 {
					claimed = k
					break
				}
			}
			if claimed < 0 {
				best, bestD := -1, cutoff2
				for k := range frects {
					dx := frects[k].x - cx
					dy := frects[k].y - cy
					if d := dx*dx + dy*dy; d < bestD {
						bestD = d
						best = k
					}
				}
				claimed = best
			}
			coarseFile[gy*NC+gx] = claimed
		}
	}

	// 细网格：file=粗格上采样；file 内 cell→symbol（rect-claim + 最近中心，限该文件符号 → 每文件格全被符号填满）。
	K := territoryFineK
	N := NC * K
	gw := (maxX - minX) / float64(N)
	gh := (maxY - minY) / float64(N)
	cellSym := make([]int, N*N)
	for i := range cellSym {
		cellSym[i] = -1
	}
	for gy := 0; gy < N; gy++ {
		cy := minY + (float64(gy)+0.5)*gh
		row := (gy / K) * NC
		for gx := 0; gx < N; gx++ {
			fi := coarseFile[row+gx/K]
			if fi < 0 {
				continue
			}
			cand := perFile[fi]
			if len(cand) == 0 {
				continue // 无符号文件：只有文件级（building），无符号格
			}
			cx := minX + (float64(gx)+0.5)*gw
			claimed := -1
			for _, gi := range cand {
				s := &syms[gi]
				if cx >= s.x0 && cx <= s.x1 && cy >= s.y0 && cy <= s.y1 {
					claimed = gi
					break
				}
			}
			if claimed < 0 {
				best, bestD := -1, math.Inf(1)
				for _, gi := range cand {
					s := &syms[gi]
					dx := s.x - cx
					dy := s.y - cy
					if d := dx*dx + dy*dy; d < bestD {
						bestD = d
						best = gi
					}
				}
				claimed = best
			}
			cellSym[gy*N+gx] = claimed
		}
	}

	corner := func(cx, cy int) int { return cy*(N+1) + cx }
	fileAt := func(gx, gy int) int {
		if gx < 0 || gy < 0 || gx >= N || gy >= N {
			return -1
		}
		return coarseFile[(gy/K)*NC+gx/K]
	}
	symAt := func(gx, gy int) int {
		if gx < 0 || gy < 0 || gx >= N || gy >= N {
			return -1
		}
		return cellSym[gy*N+gx]
	}
	pkgOfFileIdx := func(fi int) int {
		if fi < 0 {
			return -1
		}
		return frects[fi].pkgIdx
	}
	contOfSym := func(s int) int {
		if s < 0 {
			return -1
		}
		return syms[s].contIdx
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
	symEdges := map[int]map[[2]int]bool{}
	contEdges := map[int]map[[2]int]bool{}
	fileEdges := map[int]map[[2]int]bool{}
	pkgEdges := map[int]map[[2]int]bool{}
	for gy := 0; gy < N; gy++ {
		for gx := 0; gx < N; gx++ {
			fi := fileAt(gx, gy)
			if fi < 0 {
				continue
			}
			p := pkgOfFileIdx(fi)
			s := symAt(gx, gy)
			ci := contOfSym(s)
			type side struct{ nx, ny, a1x, a1y, a2x, a2y int }
			sides := [4]side{
				{gx + 1, gy, gx + 1, gy, gx + 1, gy + 1},
				{gx - 1, gy, gx, gy, gx, gy + 1},
				{gx, gy + 1, gx, gy + 1, gx + 1, gy + 1},
				{gx, gy - 1, gx, gy, gx + 1, gy},
			}
			for _, sd := range sides {
				a, b := corner(sd.a1x, sd.a1y), corner(sd.a2x, sd.a2y)
				if fileAt(sd.nx, sd.ny) != fi {
					addEdge(fileEdges, fi, a, b)
				}
				if pkgOfFileIdx(fileAt(sd.nx, sd.ny)) != p {
					addEdge(pkgEdges, p, a, b)
				}
				if s >= 0 {
					if symAt(sd.nx, sd.ny) != s {
						addEdge(symEdges, s, a, b)
					}
					if contOfSym(symAt(sd.nx, sd.ny)) != ci {
						addEdge(contEdges, ci, a, b)
					}
				}
			}
		}
	}

	cornerWorld := func(cid int) [2]float64 {
		return [2]float64{minX + float64(cid%(N+1))*gw, minY + float64(cid/(N+1))*gh}
	}
	// 共享简化（两侧丢同一批点）+ 四级统一 Chaikin → 子块并集精确等于父块、严丝合缝。keep 取所有边
	// 的并（symEdges 覆盖细处，fileEdges 覆盖无符号文件海岸线）。
	keep := sharedKeepSet(cornerWorld, math.Min(gw, gh)*sharedSimplifyMul, symEdges, fileEdges)
	return territoryResult{
		pkg:       reconstructChaikin(pkgEdges, pkgIDs, cornerWorld, keep, territoryChaikin),
		file:      reconstructChaikin(fileEdges, fileIDs, cornerWorld, keep, territoryChaikin),
		container: reconstructChaikin(contEdges, contIDs, cornerWorld, keep, territoryChaikin),
		symbol:    reconstructChaikin(symEdges, symIDs, cornerWorld, keep, territoryChaikin),
	}
}

// sharedKeepSet 在**共享**边界图上算"保留哪些角点"：相邻区域共用同一 cornerID，故丢点决策一致 →
// 简化后两侧边界仍完全重合（无缝），再各自 Chaikin 圆滑也对称重合 = 既无缝又自然弯曲。
// 保留：junction(degree≠2，三块交汇/端点) + 垂距≥eps 的显著拐点；丢：degree2 的近共线点（塌楼梯直段）。
func sharedKeepSet(cornerWorld func(int) [2]float64, eps float64, edgeSets ...map[int]map[[2]int]bool) map[int]bool {
	adj := map[int]map[int]bool{}
	link := func(a, b int) {
		if adj[a] == nil {
			adj[a] = map[int]bool{}
		}
		adj[a][b] = true
	}
	for _, allEdges := range edgeSets {
		for _, es := range allEdges {
			for e := range es {
				link(e[0], e[1])
				link(e[1], e[0])
			}
		}
	}
	keep := make(map[int]bool, len(adj))
	for c := range adj {
		if len(adj[c]) != 2 { // junction / 端点：保留（防三岔口撕裂）
			keep[c] = true
			continue
		}
		ns := make([]int, 0, 2)
		for n := range adj[c] {
			ns = append(ns, n)
		}
		if distPointSeg(cornerWorld(c), cornerWorld(ns[0]), cornerWorld(ns[1])) >= eps {
			keep[c] = true // 显著拐点：保留
		}
	}
	return keep
}

// reconstructChaikin 用共享保留集重建各区域环并 Chaikin 圆滑：相邻区域共用角点 + 共享丢点 →
// 简化后边界重合，Chaikin（共享边上两侧对称同点）后仍**无缝**且**自然弯曲**。小块兜底不塌没。
func reconstructChaikin(byRegion map[int]map[[2]int]bool, names []string, cornerWorld func(int) [2]float64, keep map[int]bool, chaikinIters int) map[string][][][2]float64 {
	out := make(map[string][][][2]float64, len(byRegion))
	for idx, es := range byRegion {
		if len(es) == 0 {
			continue
		}
		for _, ring := range chainEdges(es) {
			if len(ring) < 4 {
				continue
			}
			pts := make([][2]float64, 0, len(ring))
			for _, cid := range ring {
				if keep[cid] {
					pts = append(pts, cornerWorld(cid))
				}
			}
			if len(pts) < 4 { // 兜底：简化后太少（孤立小块）→ 用全角点，不让小区域消失
				pts = pts[:0]
				for _, cid := range ring {
					pts = append(pts, cornerWorld(cid))
				}
			}
			if len(pts) >= 3 {
				out[names[idx]] = append(out[names[idx]], chaikinClosed(pts, chaikinIters))
			}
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
