package graph

import (
	"math"
	"sort"
	"strconv"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// map_territory_power.go：色块分区根治（设计 03，CS_MAP_POWER=1 启用，与旧栅格 computeTerritories 并存灰度）。
//
// 思路：用**加权 power 归属**（加性加权最近 = 面积∝LOC，半离散最优传输）决定每个栅格归哪个文件/符号，
// 但**渲染仍走栅格**（格子阶梯 → 共享角点 + Chaikin → 自然曲折海岸线），复用旧栅格那套已验证的无缝平滑。
// 三者兼得：有机曲折（栅格渲染）+ 面积∝LOC（power 归属）+ 精确平铺（栅格被完整划分、无露底缝）。
//
//	L0 栅格(cell→最近文件 + cutoff) + 形态学闭合 → 填实的包陆块（海洋只在包间，包内无楔子）；
//	L1 包内：对每个包的陆地格做加权归属（权重迭代使各文件格数 ∝ LOC）→ 重新分给文件；
//	L2 文件内：细网格对每文件的格做符号加权归属（∝LOC）；容器 = 成员符号格之并；
//	四级边集（共用栅格角点）→ sharedKeepSet + reconstructChaikin → 子块精确拼成父块、无缝弯曲。
//
// 确定性（排序遍历、argmin 取最小下标、固定迭代、无随机）。纯读时。

const (
	powerChaikin         = 2  // 共享边 Chaikin 迭代（沿用栅格档，两侧对称重合 → 无缝弯曲）
	powerWeightIters     = 60 // 加权归属调权迭代上限
	powerWeightTol       = 0.01
	powerCutoffMul       = 4.5 // 海洋判定倍数（中等：相近的包并成中等大陆、隔得远的仍分岛；大→连续大陆，小→碎岛）
	powerSimplifyMul     = 1.1 // 链 Douglas-Peucker 简化容差 = 此倍细格宽（塌栅格阶梯冗余点，降 geojson 体积；共享链两侧同样简化 → 仍无缝）
	territoryClosePasses = 16  // L0 形态学闭合趟数：回填被陆地围住的内陷海，大陆填实
)

// weightedGridAssign 给定一批格中心 + 站点(中心)，迭代调权使各站点分到的格数 ∝ targets（面积∝LOC，
// 站点位置固定 PIN）。返回每格的站点本地下标（argmin (dist² - w)）。确定性。
func weightedGridAssign(cells [][2]float64, sx, sy, targets []float64, cellArea float64, iters int, tol float64) []int {
	n := len(sx)
	assign := make([]int, len(cells))
	if n <= 1 || len(cells) == 0 {
		return assign // 全 0（单站点：整片归它）
	}
	// 目标面积下限：每个站点至少占 equal-share 的 minFrac → 防小符号/小文件塌没成 sliver（牺牲少量
	// area∝LOC 精度换"每个都看得见"，研究建议的 minimum floor）。复制一份，不改调用方。
	tg := make([]float64, n)
	sum0 := 0.0
	for i, t := range targets {
		if t > 0 {
			tg[i] = t
			sum0 += t
		}
	}
	if sum0 <= 0 {
		for i := range tg {
			tg[i] = 1
		}
		sum0 = float64(n)
	}
	const minFrac = 0.35
	floor := sum0 / float64(n) * minFrac
	for i := range tg {
		if tg[i] < floor {
			tg[i] = floor
		}
	}
	targets = tg
	totalT := 0.0
	for _, t := range targets {
		totalT += t
	}
	// 步长尺度：平均最近邻距离²（把面积赤字换成权重增量=长度²）。
	avgND := 0.0
	for i := 0; i < n; i++ {
		best := math.Inf(1)
		for j := 0; j < n; j++ {
			if j == i {
				continue
			}
			if d := math.Hypot(sx[i]-sx[j], sy[i]-sy[j]); d < best {
				best = d
			}
		}
		if !math.IsInf(best, 1) {
			avgND += best
		}
	}
	avgND /= float64(n)
	if avgND <= 0 {
		avgND = 1
	}
	step := avgND * avgND * 0.9
	w := make([]float64, n)
	totalA := float64(len(cells)) * cellArea
	for it := 0; it < iters; it++ {
		counts := make([]float64, n)
		for ci, c := range cells {
			best, bestV := 0, math.Inf(1)
			for i := 0; i < n; i++ {
				dx, dy := c[0]-sx[i], c[1]-sy[i]
				if v := dx*dx + dy*dy - w[i]; v < bestV {
					bestV = v
					best = i
				}
			}
			assign[ci] = best
			counts[best]++
		}
		if totalA <= 0 {
			break
		}
		maxErr := 0.0
		for i := 0; i < n; i++ {
			want := totalA * targets[i] / totalT
			if e := math.Abs(counts[i]*cellArea-want) / totalA; e > maxErr {
				maxErr = e
			}
		}
		if maxErr < tol {
			break
		}
		for i := 0; i < n; i++ {
			want := totalA * targets[i] / totalT
			w[i] += step * (want - counts[i]*cellArea) / totalA * float64(n)
		}
		minW := math.Inf(1)
		for i := 0; i < n; i++ {
			if w[i] < minW {
				minW = w[i]
			}
		}
		for i := 0; i < n; i++ {
			w[i] -= minW
		}
	}
	return assign
}

func computeTerritoriesPower(buildingRects map[string]layout.Rect, pkgOfFile map[string]string,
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
		x, y, x0, y0, x1, y1, area float64
		pkgIdx                     int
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
		frects = append(frects, frect{r.CenterX(), r.CenterY(), r.X, r.Y, r.Right(), r.Bottom(), math.Max(r.W*r.H, 1e-9), pi})
		widths = append(widths, r.W)
		minX, minY = math.Min(minX, r.X), math.Min(minY, r.Y)
		maxX, maxY = math.Max(maxX, r.Right()), math.Max(maxY, r.Bottom())
	}
	if len(frects) == 0 || maxX <= minX || maxY <= minY {
		return empty
	}
	sort.Float64s(widths)
	cutoff := widths[len(widths)/2] * powerCutoffMul
	cutoff2 := cutoff * cutoff
	minX -= cutoff
	minY -= cutoff
	maxX += cutoff
	maxY += cutoff

	// 符号/容器不再画色块（改用图标点，见 buildRooms）；territory 只算 pkg + file 两级。
	// symRectsByFile / groupOfByFile 参数保留（签名兼容，本实现不再用于色块）。
	_ = symRectsByFile
	_ = groupOfByFile

	// ---------- L0 粗网格：cell→最近文件 + cutoff（定陆海）----------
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
	// 形态学闭合：回填**被陆地围住的内陷海格**（不限同包）→ 大陆填实、相邻包/文件严丝合缝（对齐 map-of-github：
	// 海洋只在大陆外缘/稀疏处，相邻色块共享边界线、无内陷缝）。外缘海（邻陆 <5）不填 → 保留自然海岸线。
	// 内陷海格收回给占多数的相邻**文件**（按文件投票 → 包/文件边界沿最近文件 Voronoi 线自然走，无缝）。
	pkgOfCoarse := func(fi int) int {
		if fi < 0 {
			return -1
		}
		return frects[fi].pkgIdx
	}
	for pass := 0; pass < territoryClosePasses; pass++ {
		type fillT struct{ idx, file int }
		fills := make([]fillT, 0)
		for gy := 0; gy < NC; gy++ {
			for gx := 0; gx < NC; gx++ {
				if coarseFile[gy*NC+gx] >= 0 {
					continue
				}
				fileCnt := map[int]int{}
				land := 0
				for dy := -1; dy <= 1; dy++ {
					for dx := -1; dx <= 1; dx++ {
						if dx == 0 && dy == 0 {
							continue
						}
						nx, ny := gx+dx, gy+dy
						if nx < 0 || ny < 0 || nx >= NC || ny >= NC {
							continue
						}
						if nf := coarseFile[ny*NC+nx]; nf >= 0 {
							fileCnt[nf]++
							land++
						}
					}
				}
				if land >= 5 { // 被陆地围住的内陷海 → 收回（不限同包，相邻包间也无缝）
					domFile, domC := -1, 0
					for f, c := range fileCnt {
						if c > domC || (c == domC && f < domFile) {
							domC = c
							domFile = f
						}
					}
					fills = append(fills, fillT{gy*NC + gx, domFile})
				}
			}
		}
		if len(fills) == 0 {
			break
		}
		for _, t := range fills {
			coarseFile[t.idx] = t.file
		}
	}

	// ---------- L1：包内文件加权归属（权重∝LOC）→ 重分陆地格 ----------
	cellCenterCoarse := func(idx int) [2]float64 {
		gx, gy := idx%NC, idx/NC
		return [2]float64{minX + (float64(gx)+0.5)*cgw, minY + (float64(gy)+0.5)*cgh}
	}
	// 按包收集陆地格 + 文件。
	cellsByPkg := map[int][]int{}
	for idx, fi := range coarseFile {
		if fi >= 0 {
			cellsByPkg[pkgOfCoarse(fi)] = append(cellsByPkg[pkgOfCoarse(fi)], idx)
		}
	}
	filesByPkg := map[int][]int{}
	for fi := range frects {
		filesByPkg[frects[fi].pkgIdx] = append(filesByPkg[frects[fi].pkgIdx], fi)
	}
	cellAreaCoarse := cgw * cgh
	pkgList := make([]int, 0, len(cellsByPkg))
	for p := range cellsByPkg {
		pkgList = append(pkgList, p)
	}
	sort.Ints(pkgList)
	for _, p := range pkgList {
		pfiles := filesByPkg[p]
		if len(pfiles) <= 1 {
			continue // 单文件：整片归它，无需 power
		}
		pcells := cellsByPkg[p]
		centers := make([][2]float64, len(pcells))
		for i, idx := range pcells {
			centers[i] = cellCenterCoarse(idx)
		}
		sx := make([]float64, len(pfiles))
		sy := make([]float64, len(pfiles))
		tg := make([]float64, len(pfiles))
		for i, fi := range pfiles {
			sx[i], sy[i], tg[i] = frects[fi].x, frects[fi].y, frects[fi].area
		}
		asg := weightedGridAssign(centers, sx, sy, tg, cellAreaCoarse, powerWeightIters, powerWeightTol)
		for i, idx := range pcells {
			coarseFile[idx] = pfiles[asg[i]]
		}
	}

	// ---------- 文件/包边集（粗网格角点）→ 边级共享平滑（DP + Chaikin）。色块仅到文件层级；
	// 符号/容器不再画色块（改用图标点，见 buildRooms）→ 去杂乱、大幅降 geojson 体积。----------
	corner := func(cx, cy int) int { return cy*(NC+1) + cx }
	fileAtC := func(gx, gy int) int {
		if gx < 0 || gy < 0 || gx >= NC || gy >= NC {
			return -1
		}
		return coarseFile[gy*NC+gx]
	}
	pkgOfFileIdx := func(fi int) int {
		if fi < 0 {
			return -1
		}
		return frects[fi].pkgIdx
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
	for gy := 0; gy < NC; gy++ {
		for gx := 0; gx < NC; gx++ {
			fi := coarseFile[gy*NC+gx]
			if fi < 0 {
				continue
			}
			p := pkgOfFileIdx(fi)
			type side struct{ nx, ny, a1x, a1y, a2x, a2y int }
			sides := [4]side{
				{gx + 1, gy, gx + 1, gy, gx + 1, gy + 1},
				{gx - 1, gy, gx, gy, gx, gy + 1},
				{gx, gy + 1, gx, gy + 1, gx + 1, gy + 1},
				{gx, gy - 1, gx, gy, gx + 1, gy},
			}
			for _, sd := range sides {
				a, b := corner(sd.a1x, sd.a1y), corner(sd.a2x, sd.a2y)
				if fileAtC(sd.nx, sd.ny) != fi {
					addEdge(fileEdges, fi, a, b)
				}
				if pkgOfFileIdx(fileAtC(sd.nx, sd.ny)) != p {
					addEdge(pkgEdges, p, a, b)
				}
			}
		}
	}

	cornerWorld := func(cid int) [2]float64 {
		return [2]float64{minX + float64(cid%(NC+1))*cgw, minY + float64(cid/(NC+1))*cgh}
	}
	// 边级共享平滑：全局 junction 切链，每条链 DP 简化 + Chaikin 一次、各级共用 → 相邻/跨级共享边逐点重合
	// （gap~0）+ 栅格阶梯成自然曲折海岸线（有机）。退化 sliver 环按面积剔除。
	junction := globalJunctions(fileEdges, pkgEdges)
	cache := map[string][][2]float64{}
	simplifyEps := math.Min(cgw, cgh) * powerSimplifyMul
	areaEps := cgw * cgh * 0.5
	return territoryResult{
		pkg:       reconstructSharedSmooth(pkgEdges, pkgIDs, cornerWorld, junction, powerChaikin, simplifyEps, cache, areaEps),
		file:      reconstructSharedSmooth(fileEdges, fileIDs, cornerWorld, junction, powerChaikin, simplifyEps, cache, areaEps),
		container: map[string][][][2]float64{},
		symbol:    map[string][][][2]float64{},
	}
}

// globalJunctions 所有层边并集中 degree≠2 的角 → 平滑时钉住（三块交汇/端点/跨级 T-junction）。
func globalJunctions(edgeSets ...map[int]map[[2]int]bool) map[int]bool {
	adj := map[int]map[int]bool{}
	link := func(a, b int) {
		if adj[a] == nil {
			adj[a] = map[int]bool{}
		}
		adj[a][b] = true
	}
	for _, by := range edgeSets {
		for _, es := range by {
			for e := range es {
				link(e[0], e[1])
				link(e[1], e[0])
			}
		}
	}
	j := map[int]bool{}
	for c, ns := range adj {
		if len(ns) != 2 {
			j[c] = true
		}
	}
	return j
}

// chaikinOpen 对开链做 Chaikin 切角平滑，**钉住首尾**（共享链两端是 junction → 相邻链/各级拼接一致）。
func chaikinOpen(pts [][2]float64, iters int) [][2]float64 {
	for it := 0; it < iters; it++ {
		n := len(pts)
		if n < 3 {
			return pts
		}
		next := make([][2]float64, 0, n*2)
		next = append(next, pts[0])
		for i := 0; i < n-1; i++ {
			p, qq := pts[i], pts[i+1]
			next = append(next,
				[2]float64{0.75*p[0] + 0.25*qq[0], 0.75*p[1] + 0.25*qq[1]},
				[2]float64{0.25*p[0] + 0.75*qq[0], 0.25*p[1] + 0.75*qq[1]})
		}
		next = append(next, pts[n-1])
		pts = next
	}
	return pts
}

// chainKey 链的规范键（cornerID 序，base36）。
func chainKey(ids []int) string {
	b := make([]byte, 0, len(ids)*5)
	for _, id := range ids {
		b = strconv.AppendInt(b, int64(id), 36)
		b = append(b, ',')
	}
	return string(b)
}

// simplifyDP 对开链做 Douglas-Peucker 简化（钉首尾，塌近共线点），降顶点数。确定性。
func simplifyDP(pts [][2]float64, eps float64) [][2]float64 {
	n := len(pts)
	if n < 3 || eps <= 0 {
		return pts
	}
	keep := make([]bool, n)
	keep[0], keep[n-1] = true, true
	var rec func(lo, hi int)
	rec = func(lo, hi int) {
		if hi <= lo+1 {
			return
		}
		a, b := pts[lo], pts[hi]
		maxD, maxI := -1.0, -1
		for i := lo + 1; i < hi; i++ {
			if d := distPointSeg(pts[i], a, b); d > maxD {
				maxD = d
				maxI = i
			}
		}
		if maxD > eps && maxI > 0 {
			keep[maxI] = true
			rec(lo, maxI)
			rec(maxI, hi)
		}
	}
	rec(0, n-1)
	out := make([][2]float64, 0, n)
	for i, p := range pts {
		if keep[i] {
			out = append(out, p)
		}
	}
	return out
}

// sharedChain 取/算一条链（两端 junction）的共享平滑结果（DP 简化 + Chaikin；缓存按规范方向，反向取反）。
func sharedChain(ids []int, cornerWorld func(int) [2]float64, iters int, simplifyEps float64, cache map[string][][2]float64) [][2]float64 {
	rev := len(ids) >= 2 && ids[0] > ids[len(ids)-1]
	canon := ids
	if rev {
		canon = make([]int, len(ids))
		for i := range ids {
			canon[i] = ids[len(ids)-1-i]
		}
	}
	key := chainKey(canon)
	sm, ok := cache[key]
	if !ok {
		pts := make([][2]float64, len(canon))
		for i, c := range canon {
			pts[i] = cornerWorld(c)
		}
		sm = chaikinOpen(simplifyDP(pts, simplifyEps), iters)
		cache[key] = sm
	}
	out := make([][2]float64, len(sm))
	if rev {
		for i := range sm {
			out[i] = sm[len(sm)-1-i]
		}
	} else {
		copy(out, sm)
	}
	return out
}

// reconstructSharedSmooth 按全局 junction 把每个区域环切成链，每链共享平滑后拼回 → 相邻/跨级共享边逐点重合
// （无缝），非 junction 处自然弯曲。无 junction 的孤环整体 chaikinClosed。退化 sliver（面积 < areaEps）剔除，
// 全小则保最大（不让区域消失）。确定性。
func reconstructSharedSmooth(byRegion map[int]map[[2]int]bool, names []string, cornerWorld func(int) [2]float64,
	junction map[int]bool, iters int, simplifyEps float64, cache map[string][][2]float64, areaEps float64) map[string][][][2]float64 {
	out := make(map[string][][][2]float64, len(byRegion))
	idxs := make([]int, 0, len(byRegion))
	for idx := range byRegion {
		idxs = append(idxs, idx)
	}
	sort.Ints(idxs)
	for _, idx := range idxs {
		rings := make([][][2]float64, 0, 2)
		for _, ring := range chainEdges(byRegion[idx]) {
			n := len(ring)
			if n < 3 {
				continue
			}
			start := -1
			for i, c := range ring {
				if junction[c] {
					start = i
					break
				}
			}
			if start < 0 {
				pts := make([][2]float64, n)
				for i, c := range ring {
					pts[i] = cornerWorld(c)
				}
				rings = append(rings, chaikinClosed(simplifyDP(pts, simplifyEps), iters))
				continue
			}
			full := make([][2]float64, 0, n*2)
			i := start
			for guard := 0; guard <= n; guard++ {
				chain := []int{ring[i]}
				k := i
				for steps := 0; steps < n; steps++ {
					k = (k + 1) % n
					chain = append(chain, ring[k])
					if junction[ring[k]] {
						break
					}
				}
				sm := sharedChain(chain, cornerWorld, iters, simplifyEps, cache)
				if len(full) > 0 && len(sm) > 0 {
					sm = sm[1:]
				}
				full = append(full, sm...)
				i = k
				if i == start {
					break
				}
			}
			for len(full) >= 2 && full[0] == full[len(full)-1] {
				full = full[:len(full)-1]
			}
			if len(full) >= 3 {
				rings = append(rings, full)
			}
		}
		kept := make([][][2]float64, 0, len(rings))
		maxA, maxI := -1.0, -1
		for i, r := range rings {
			a := ringArea(r)
			if a > maxA {
				maxA, maxI = a, i
			}
			if a >= areaEps {
				kept = append(kept, r)
			}
		}
		if len(kept) == 0 && maxI >= 0 {
			kept = append(kept, rings[maxI])
		}
		if len(kept) > 0 {
			out[names[idx]] = kept
		}
	}
	return out
}
