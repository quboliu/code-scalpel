package graph

import (
	"math"
	"sort"
	"strconv"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// map_territory_power.go：加权 power diagram 色块分区（设计 03，根治露底缝）。CS_MAP_POWER=1 启用，
// 与旧栅格法 computeTerritories 并存灰度。流程：
//
//	L0 栅格(包粒度 + cutoff + 形态学闭合) → 填实的包陆块（海洋只在包间，包内无楔子）；
//	L1 包内文件 = power diagram(种子=固化中心 PIN、权重∝LOC) 经 SH 裁剪到包块 → 精确平铺；
//	L2 文件内符号 = 同上裁剪到文件块；容器 = 成员符号 cell 的边 XOR 并；
//	全部顶点全局吸附(snap) → 共享边 sharedKeepSet + Chaikin（复用 map_territory.go 机制）
//	→ 子块并集精确等于父块、无缝且自然弯曲。
//
// 确定性（排序遍历、固定迭代、无随机）。纯读时。

const (
	powerRelaxIters = 140  // 调权迭代上限
	powerRelaxTol   = 0.02 // 面积相对误差收敛阈
	powerSnapDenom  = 4e5  // 顶点吸附量化分母（Q=bbox 跨度/此值）：合并 FP 分歧、远小于真实特征 → 共享边对齐
	powerChaikin    = 2    // 共享边 Chaikin 迭代（同档，两侧对称重合 → 无缝弯曲）

	territoryClosePasses = 16 // L0 形态学闭合趟数：回填同包内凹海格，把包陆块填实（楔子并入包，交 power diagram 再分）
)

// 共享简化容差 = 此倍 Q（吸附格宽）。0 = 不简化（切片 2 验证精确平铺）；>0 削近共线点（切片 3 更顺）。
const powerSimplifyMul = 6.0

// vtable 顶点吸附表：世界点按 Q 量化为整数键 → 全局唯一 id，合并 FP 分歧使相邻子块共享边对齐。
type vtable struct {
	ids map[[2]int]int
	pts [][2]float64
	q   float64
}

func newVtable(q float64) *vtable {
	if q <= 0 {
		q = 1e-9
	}
	return &vtable{ids: map[[2]int]int{}, q: q}
}

func (v *vtable) id(p [2]float64) int {
	k := [2]int{int(math.Round(p[0] / v.q)), int(math.Round(p[1] / v.q))}
	if id, ok := v.ids[k]; ok {
		return id
	}
	id := len(v.pts)
	v.ids[k] = id
	v.pts = append(v.pts, p)
	return id
}

// ringIDs 把世界环转吸附 id 序列（去相邻重复 + 闭合重复）。
func (v *vtable) ringIDs(ring [][2]float64) []int {
	if len(ring) == 0 {
		return nil
	}
	ids := make([]int, 0, len(ring))
	for _, p := range ring {
		id := v.id(p)
		if len(ids) > 0 && ids[len(ids)-1] == id {
			continue
		}
		ids = append(ids, id)
	}
	for len(ids) >= 2 && ids[0] == ids[len(ids)-1] {
		ids = ids[:len(ids)-1]
	}
	return ids
}

func sortedKeys(m map[string][][][2]float64) []string {
	ks := make([]string, 0, len(m))
	for k := range m {
		ks = append(ks, k)
	}
	sort.Strings(ks)
	return ks
}

// ringsToEdges 把"名称→世界环集"转成 reconstructChaikin 需要的 byRegion 边集 + names（吸附 id 对）。
func ringsToEdges(ringsByName map[string][][][2]float64, vt *vtable) (map[int]map[[2]int]bool, []string) {
	names := sortedKeys(ringsByName)
	byRegion := make(map[int]map[[2]int]bool, len(names))
	for idx, name := range names {
		es := map[[2]int]bool{}
		for _, ring := range ringsByName[name] {
			ids := vt.ringIDs(ring)
			n := len(ids)
			if n < 3 {
				continue
			}
			for i := 0; i < n; i++ {
				a, b := ids[i], ids[(i+1)%n]
				if a == b {
					continue
				}
				if a > b {
					a, b = b, a
				}
				es[[2]int{a, b}] = true
			}
		}
		if len(es) > 0 {
			byRegion[idx] = es
		}
	}
	return byRegion, names
}

// computeTerritoriesPower 见文件头注释。
func computeTerritoriesPower(buildingRects map[string]layout.Rect, pkgOfFile map[string]string,
	symRectsByFile map[string]map[string]layout.Rect, groupOfByFile map[string]map[string]string) territoryResult {
	empty := territoryResult{pkg: map[string][][][2]float64{}, file: map[string][][][2]float64{}, container: map[string][][][2]float64{}, symbol: map[string][][][2]float64{}}
	if len(buildingRects) == 0 {
		return empty
	}

	// ---------- L0：栅格(包粒度) + cutoff + 形态学闭合 → 填实的包陆块 ----------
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
	// 形态学闭合：回填同包内凹海格 → 包陆块填实（楔子并入包，交给 power diagram 再分给文件）。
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
				pkgSet := map[int]bool{}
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
							pkgSet[pkgOfCoarse(nf)] = true
							land++
						}
					}
				}
				if land >= 5 && len(pkgSet) == 1 {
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

	// 包陆块环（世界坐标，按包栅格边界 chainEdges）：海洋只在包间。
	gridCorner := func(cx, cy int) int { return cy*(NC+1) + cx }
	gridCornerWorld := func(cid int) [2]float64 {
		return [2]float64{minX + float64(cid%(NC+1))*cgw, minY + float64(cid/(NC+1))*cgh}
	}
	pkgGridEdges := map[int]map[[2]int]bool{}
	addPkgEdge := func(key, a, b int) {
		if key < 0 {
			return
		}
		if a > b {
			a, b = b, a
		}
		e := pkgGridEdges[key]
		if e == nil {
			e = map[[2]int]bool{}
			pkgGridEdges[key] = e
		}
		e[[2]int{a, b}] = true
	}
	cellPkg := func(gx, gy int) int {
		if gx < 0 || gy < 0 || gx >= NC || gy >= NC {
			return -1
		}
		return pkgOfCoarse(coarseFile[gy*NC+gx])
	}
	for gy := 0; gy < NC; gy++ {
		for gx := 0; gx < NC; gx++ {
			p := cellPkg(gx, gy)
			if p < 0 {
				continue
			}
			type side struct{ nx, ny, a1x, a1y, a2x, a2y int }
			sides := [4]side{
				{gx + 1, gy, gx + 1, gy, gx + 1, gy + 1},
				{gx - 1, gy, gx, gy, gx, gy + 1},
				{gx, gy + 1, gx, gy + 1, gx + 1, gy + 1},
				{gx, gy - 1, gx, gy, gx + 1, gy},
			}
			for _, sd := range sides {
				if cellPkg(sd.nx, sd.ny) != p {
					addPkgEdge(p, gridCorner(sd.a1x, sd.a1y), gridCorner(sd.a2x, sd.a2y))
				}
			}
		}
	}
	// 每包的陆块环（可多岛）。
	pkgBlobRings := make(map[string][][][2]float64, len(pkgIDs))
	for pi, es := range pkgGridEdges {
		for _, ring := range chainEdges(es) {
			if len(ring) < 3 {
				continue
			}
			pts := make([][2]float64, 0, len(ring))
			for _, cid := range ring {
				pts = append(pts, gridCornerWorld(cid))
			}
			pkgBlobRings[pkgIDs[pi]] = append(pkgBlobRings[pkgIDs[pi]], pts)
		}
	}

	// ---------- L1：包内文件 = power diagram 裁剪到包陆块 ----------
	fileRings := make(map[string][][][2]float64, len(fileIDs))
	// 文件下标按包归组。
	filesByPkg := map[int][]int{}
	for fi := range frects {
		filesByPkg[frects[fi].pkgIdx] = append(filesByPkg[frects[fi].pkgIdx], fi)
	}
	for pi, pkg := range pkgIDs {
		blobs := pkgBlobRings[pkg]
		if len(blobs) == 0 {
			continue
		}
		pfiles := filesByPkg[pi]
		// 文件→所属岛（中心落入；否则最近岛）。
		assign := make([]int, len(pfiles))
		for k, fi := range pfiles {
			c := [2]float64{frects[fi].x, frects[fi].y}
			bi := -1
			for bj, ring := range blobs {
				if pointInRing(c, ring) {
					bi = bj
					break
				}
			}
			if bi < 0 {
				bestD := math.Inf(1)
				for bj, ring := range blobs {
					ip := ringCentroid(ring)
					if d := (ip[0]-c[0])*(ip[0]-c[0]) + (ip[1]-c[1])*(ip[1]-c[1]); d < bestD {
						bestD = d
						bi = bj
					}
				}
			}
			assign[k] = bi
		}
		for bj, ring := range blobs {
			// 本岛文件
			idxs := make([]int, 0)
			for k, fi := range pfiles {
				if assign[k] == bj {
					idxs = append(idxs, fi)
				}
			}
			if len(idxs) == 0 {
				continue // 空岛（不该发生）→ 跳过
			}
			if len(idxs) == 1 {
				fileRings[fileIDs[idxs[0]]] = append(fileRings[fileIDs[idxs[0]]], ring)
				continue
			}
			sites := make([]wsite, len(idxs))
			targets := make([]float64, len(idxs))
			bMinX, bMinY := math.Inf(1), math.Inf(1)
			bMaxX, bMaxY := math.Inf(-1), math.Inf(-1)
			for _, p := range ring {
				bMinX, bMinY = math.Min(bMinX, p[0]), math.Min(bMinY, p[1])
				bMaxX, bMaxY = math.Max(bMaxX, p[0]), math.Max(bMaxY, p[1])
			}
			mx := (bMaxX - bMinX + bMaxY - bMinY) * 0.01
			for k, fi := range idxs {
				sites[k] = wsite{x: frects[fi].x, y: frects[fi].y}
				targets[k] = math.Max((frects[fi].x1-frects[fi].x0)*(frects[fi].y1-frects[fi].y0), 1e-9)
			}
			cells := relaxToTargets(sites, targets, bMinX-mx, bMinY-mx, bMaxX+mx, bMaxY+mx, powerRelaxIters, powerRelaxTol)
			for k, fi := range idxs {
				if k >= len(cells) || len(cells[k]) < 3 {
					continue
				}
				frag := shClip(ring, cells[k])
				if len(frag) >= 3 && ringArea(frag) > 0 {
					fileRings[fileIDs[fi]] = append(fileRings[fileIDs[fi]], frag)
				}
			}
		}
	}

	// ---------- L2：文件内符号 = power diagram 裁剪到文件块；容器 = 成员符号边 XOR 并 ----------
	symRings := make(map[string][][][2]float64)
	symContainer := map[string]string{} // symID → 容器名（无则 ""）
	for _, f := range fileIDs {
		frags := fileRings[f]
		if len(frags) == 0 {
			continue
		}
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
		sites := make([]wsite, len(ids))
		targets := make([]float64, len(ids))
		for k, id := range ids {
			r := sr[id]
			sites[k] = wsite{x: r.CenterX(), y: r.CenterY()}
			targets[k] = math.Max(r.W*r.H, 1e-9)
			if g := grp[id]; len(g) > 2 && g[0] == 'C' && g[1] == ':' {
				symContainer[id] = g[2:]
			}
		}
		// 文件整体 bbox（覆盖所有 frag）。
		bMinX, bMinY := math.Inf(1), math.Inf(1)
		bMaxX, bMaxY := math.Inf(-1), math.Inf(-1)
		for _, ring := range frags {
			for _, p := range ring {
				bMinX, bMinY = math.Min(bMinX, p[0]), math.Min(bMinY, p[1])
				bMaxX, bMaxY = math.Max(bMaxX, p[0]), math.Max(bMaxY, p[1])
			}
		}
		mx := (bMaxX - bMinX + bMaxY - bMinY) * 0.01
		var cells [][][2]float64
		if len(ids) == 1 {
			cells = [][][2]float64{{{bMinX - mx, bMinY - mx}, {bMaxX + mx, bMinY - mx}, {bMaxX + mx, bMaxY + mx}, {bMinX - mx, bMaxY + mx}}}
		} else {
			cells = relaxToTargets(sites, targets, bMinX-mx, bMinY-mx, bMaxX+mx, bMaxY+mx, powerRelaxIters, powerRelaxTol)
		}
		for k, id := range ids {
			if k >= len(cells) || len(cells[k]) < 3 {
				continue
			}
			for _, frag := range frags {
				piece := shClip(frag, cells[k])
				if len(piece) >= 3 && ringArea(piece) > 0 {
					symRings[id] = append(symRings[id], piece)
				}
			}
		}
	}

	// ---------- 顶点全局吸附；粗级边界 = 细级 edge-XOR 派生（共享同一批顶点）----------
	q := math.Max(maxX-minX, maxY-minY) / powerSnapDenom
	vt := newVtable(q)
	cornerWorld := func(id int) [2]float64 {
		if id < 0 || id >= len(vt.pts) {
			return [2]float64{0, 0}
		}
		return vt.pts[id]
	}
	// 符号边集（最细），及 边→相邻符号。
	symBy, symNames := ringsToEdges(symRings, vt)
	edgeSym := map[[2]int][]string{}
	for idx, name := range symNames {
		for e := range symBy[idx] {
			edgeSym[e] = append(edgeSym[e], name)
		}
	}
	symFile := map[string]string{} // symID → 文件
	for f, sr := range symRectsByFile {
		for id := range sr {
			symFile[id] = f
		}
	}

	// 文件边集：有符号文件 = 其符号边 XOR（恰一个本文件成员相邻）；无符号文件 = 直接裁剪环。
	fileEdgeSet := map[string]map[[2]int]bool{}
	for e, syms := range edgeSym {
		cnt := map[string]int{}
		for _, s := range syms {
			cnt[symFile[s]]++
		}
		for f, c := range cnt {
			if c == 1 {
				if fileEdgeSet[f] == nil {
					fileEdgeSet[f] = map[[2]int]bool{}
				}
				fileEdgeSet[f][e] = true
			}
		}
	}
	for f, rings := range fileRings {
		if sr := symRectsByFile[f]; len(sr) > 0 {
			continue // 有符号：已由符号 XOR 派生
		}
		es := edgesFromRings(rings, vt)
		if len(es) > 0 {
			fileEdgeSet[f] = es
		}
	}
	fileBy, fileNames := mapToByRegion(fileEdgeSet)

	// 包边集：文件边 XOR（恰一个本包成员相邻）。territories.pkg = 文件并（含全部交点顶点 → 跨级平滑一致）。
	pkgNameOfFile := map[string]string{}
	for fi, name := range fileIDs {
		pkgNameOfFile[name] = pkgIDs[frects[fi].pkgIdx]
	}
	edgeFile := map[[2]int][]string{}
	for f, es := range fileEdgeSet {
		for e := range es {
			edgeFile[e] = append(edgeFile[e], f)
		}
	}
	pkgEdgeSet := map[string]map[[2]int]bool{}
	for e, fs := range edgeFile {
		cnt := map[string]int{}
		for _, f := range fs {
			cnt[pkgNameOfFile[f]]++
		}
		for p, c := range cnt {
			if c == 1 {
				if pkgEdgeSet[p] == nil {
					pkgEdgeSet[p] = map[[2]int]bool{}
				}
				pkgEdgeSet[p][e] = true
			}
		}
	}
	pkgBy, pkgNames := mapToByRegion(pkgEdgeSet)

	// 容器边集：成员符号边 XOR（恰一个本容器成员相邻）。
	contEdgeSet := map[string]map[[2]int]bool{}
	for e, syms := range edgeSym {
		cnt := map[string]int{}
		for _, s := range syms {
			if c := symContainer[s]; c != "" {
				cnt[c]++
			}
		}
		for c, n := range cnt {
			if n == 1 {
				if contEdgeSet[c] == nil {
					contEdgeSet[c] = map[[2]int]bool{}
				}
				contEdgeSet[c][e] = true
			}
		}
	}
	contBy, contNames := mapToByRegion(contEdgeSet)

	// ---------- 边级共享平滑：全局 junction 切链，每条链只平滑一次、各级共用 → 子块精确拼成父块 + 无缝弯曲 ----------
	junction := globalJunctions(symBy, fileBy, pkgBy, contBy)
	cache := map[string][][2]float64{}
	areaEps := (q * 50) * (q * 50) // sliver 剔除阈：远大于 snap 退化环(~Q²)、远小于真实最小特征
	return territoryResult{
		pkg:       reconstructSharedSmooth(pkgBy, pkgNames, cornerWorld, junction, powerChaikin, cache, areaEps),
		file:      reconstructSharedSmooth(fileBy, fileNames, cornerWorld, junction, powerChaikin, cache, areaEps),
		container: reconstructSharedSmooth(contBy, contNames, cornerWorld, junction, powerChaikin, cache, areaEps),
		symbol:    reconstructSharedSmooth(symBy, symNames, cornerWorld, junction, powerChaikin, cache, areaEps),
	}
}

// edgesFromRings 把世界环集转吸附 id 边集（无符号文件兜底用）。
func edgesFromRings(rings [][][2]float64, vt *vtable) map[[2]int]bool {
	es := map[[2]int]bool{}
	for _, ring := range rings {
		ids := vt.ringIDs(ring)
		n := len(ids)
		if n < 3 {
			continue
		}
		for i := 0; i < n; i++ {
			a, b := ids[i], ids[(i+1)%n]
			if a == b {
				continue
			}
			if a > b {
				a, b = b, a
			}
			es[[2]int{a, b}] = true
		}
	}
	return es
}

// mapToByRegion 把"名称→边集"转 reconstruct 需要的 idx→边集 + 排序 names。
func mapToByRegion(m map[string]map[[2]int]bool) (map[int]map[[2]int]bool, []string) {
	names := make([]string, 0, len(m))
	for k := range m {
		names = append(names, k)
	}
	sort.Strings(names)
	by := make(map[int]map[[2]int]bool, len(names))
	for idx, name := range names {
		if len(m[name]) > 0 {
			by[idx] = m[name]
		}
	}
	return by, names
}

// globalJunctions 所有层边并集中 degree≠2 的角 → 平滑时钉住（三块交汇/端点/T 形交点，含跨级 T-junction）。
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

// chaikinOpen 对开链做 Chaikin 切角平滑，**钉住首尾**（共享链两端是 junction，钉住 → 相邻链/各级拼接一致）。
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

// sharedChain 取/算一条链（两端 junction）的共享平滑结果（缓存按规范方向，反向取反）。
func sharedChain(ids []int, cornerWorld func(int) [2]float64, iters int, cache map[string][][2]float64) [][2]float64 {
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
		sm = chaikinOpen(pts, iters)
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
// （无缝），非 junction 处自然弯曲。无 junction 的孤环整体 chaikinClosed。退化 sliver 环（面积 < areaEps）
// 剔除——edge-XOR 在 snap 不完美的近退化处会留 area≈0 小环；全小则保最大（不让区域消失）。确定性。
func reconstructSharedSmooth(byRegion map[int]map[[2]int]bool, names []string, cornerWorld func(int) [2]float64,
	junction map[int]bool, iters int, cache map[string][][2]float64, areaEps float64) map[string][][][2]float64 {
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
			if start < 0 { // 无 junction：孤环整体平滑
				pts := make([][2]float64, n)
				for i, c := range ring {
					pts[i] = cornerWorld(c)
				}
				rings = append(rings, chaikinClosed(pts, iters))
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
				sm := sharedChain(chain, cornerWorld, iters, cache)
				if len(full) > 0 && len(sm) > 0 {
					sm = sm[1:] // 去重接缝 junction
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
		// 剔除退化 sliver；全小则保最大（不让区域消失）。
		kept := make([][][2]float64, 0, len(rings))
		maxA, maxI := -1.0, -1
		for i, r := range rings {
			if a := ringArea(r); a > maxA {
				maxA, maxI = a, i
			}
			if ringArea(r) >= areaEps {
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
