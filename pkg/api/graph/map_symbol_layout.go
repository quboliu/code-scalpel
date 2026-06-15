package graph

// map_symbol_layout.go：文件内符号布局。
//
// 当前算法是「容器聚合 + 确定性径向铺开 + LOC 种子面积」：
//   ① 容器聚合（语言无关）：方法/成员按 DEFINES/CONTAINS 边聚到它的类/结构体/接口/枚举；
//      无容器的符号（自由函数、常量、变量、Rust 全部方法）按 Kind 分组；
//   ② 径向铺开：Function/Method 优先从文件中心开始，后续符号沿黄金角螺旋均匀向外扩散；
//   ③ province 裁剪：有文件色块多边形时，用中心射线到边界的距离限制落点，保证 symbol 中心在色块内；
//   ④ 面积∝LOC：每符号种子矩形面积按代码行数估算，大函数/方法在 territory 计算中仍有更大影响。
// 纯函数、确定性（排序后布局；phase 来自稳定 hash）。

import (
	"hash/fnv"
	"math"
	"sort"

	csneo4j "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

const (
	goldenAngle = 2.39996322972865332
)

// symbolLayout 是 arrangeSymbols 产物：符号种子矩形（territory 种子 + 路由用）+ 符号→组映射
// （territory 聚合到容器/kind 区）+ 容器成员数。符号最终渲染成平滑色块（computeSymbolTerritories），
// 矩形只作种子/路由，不直接画。
type symbolLayout struct {
	leaf        map[string]layout.Rect // 符号种子矩形（面积∝LOC → 平滑色块大小∝LOC）
	groupOf     map[string]string      // 符号 → 组 key（"C:容器" / "G:func/type/const/var"），territory 聚合
	memberCount map[string]int         // 容器 id → 文件内成员数
}

// arrangeSymbols 文件内符号布局。container = member_id→container_id（语言无关，来自 DEFINES/CONTAINS）。
func arrangeSymbols(syms []csneo4j.ProjectSymbol, container map[string]string, box layout.Rect) symbolLayout {
	return arrangeSymbolsInProvince(syms, container, box, nil)
}

// arrangeSymbolsInProvince 文件内符号径向布局：
//   - 保留容器聚合和 kind 分组语义；
//   - Function/Method 优先从中心向外铺开；
//   - province 可用时，用文件色块边界裁剪射线，保证 symbol 中心落在文件色块内；
//   - 无 province 时回退到文件矩形内的确定性黄金角螺旋。
func arrangeSymbolsInProvince(syms []csneo4j.ProjectSymbol, container map[string]string, box layout.Rect, province [][][2]float64) symbolLayout {
	out := symbolLayout{leaf: map[string]layout.Rect{}, groupOf: map[string]string{}, memberCount: map[string]int{}}
	if len(syms) == 0 || box.W <= 0 || box.H <= 0 {
		return out
	}
	byID := make(map[string]csneo4j.ProjectSymbol, len(syms))
	idset := make(map[string]bool, len(syms))
	for _, s := range syms {
		byID[s.ID] = s
		idset[s.ID] = true
	}
	// containerOf：解析符号的容器（须同文件、是容器 kind、非自身），否则 ""。
	containerOf := func(id string) string {
		c := container[id]
		if c == "" || c == id || !idset[c] {
			return ""
		}
		if !isContainerKind(byID[c].Kind) {
			return ""
		}
		return c
	}
	// 哪些容器有≥1 成员（这些作 frame；无成员的类落 types 组当普通卡片）。
	usedContainer := map[string]bool{}
	for _, s := range syms {
		if c := containerOf(s.ID); c != "" {
			usedContainer[c] = true
		}
	}
	loc := func(id string) float64 {
		s := byID[id]
		l := float64(s.EndLine - s.StartLine + 1)
		if l < 1 {
			l = 1
		}
		return l
	}
	leaves := make([]symbolRadialItem, 0, len(syms))
	for _, s := range syms {
		if usedContainer[s.ID] {
			continue
		}
		group := kindBucket(s.Kind)
		if c := containerOf(s.ID); c != "" {
			group = "C:" + c
			out.memberCount[c]++
		}
		leaves = append(leaves, symbolRadialItem{
			id:        s.ID,
			kind:      s.Kind,
			name:      s.Name,
			startLine: s.StartLine,
			loc:       loc(s.ID),
			group:     group,
		})
	}
	if len(leaves) == 0 {
		return out
	}
	sort.Slice(leaves, func(i, j int) bool {
		pi, pj := radialKindPriority(leaves[i].kind), radialKindPriority(leaves[j].kind)
		if pi != pj {
			return pi < pj
		}
		if leaves[i].loc != leaves[j].loc {
			return leaves[i].loc > leaves[j].loc
		}
		if leaves[i].startLine != leaves[j].startLine {
			return leaves[i].startLine < leaves[j].startLine
		}
		if leaves[i].name != leaves[j].name {
			return leaves[i].name < leaves[j].name
		}
		return leaves[i].id < leaves[j].id
	})
	totalLoc := 0.0
	for i := range leaves {
		totalLoc += leaves[i].loc
	}
	if totalLoc <= 0 {
		totalLoc = float64(len(leaves))
	}
	centers := radialSymbolCenters(leaves, box, province)
	for i, item := range leaves {
		c := centers[i]
		out.leaf[item.id] = radialSymbolRect(c, item.loc, totalLoc, len(leaves), box)
		out.groupOf[item.id] = item.group
	}
	return out
}

type symbolRadialItem struct {
	id        string
	kind      string
	name      string
	startLine int
	loc       float64
	group     string
}

func radialKindPriority(k string) int {
	switch k {
	case "Function", "Method":
		return 0
	case "Struct", "Class", "Interface", "Enum", "NamedType", "TypeAlias":
		return 1
	case "Constant":
		return 2
	case "Variable", "Field":
		return 3
	default:
		return 4
	}
}

type point2 struct {
	x float64
	y float64
}

func radialSymbolCenters(items []symbolRadialItem, box layout.Rect, province [][][2]float64) []point2 {
	centers := make([]point2, len(items))
	if len(items) == 0 {
		return centers
	}
	center, useProvince := radialLayoutCenter(box, province)
	centers[0] = center
	phase := radialPhase(items)
	margin := math.Min(box.W, box.H) * 0.035
	if margin < 4 {
		margin = 4
	}
	for i := 1; i < len(items); i++ {
		theta := phase + float64(i-1)*goldenAngle
		dx, dy := math.Cos(theta), math.Sin(theta)
		limit := rayRectExitDistance(center, dx, dy, box)
		if useProvince {
			if d := rayProvinceExitDistance(center, dx, dy, province); d > 0 && d < limit {
				limit = d
			}
		}
		if limit < margin {
			limit = margin
		}
		frac := math.Sqrt(float64(i) / float64(len(items)))
		radius := (limit - margin) * frac * 0.92
		p := point2{x: center.x + dx*radius, y: center.y + dy*radius}
		if useProvince && !pointInProvince(p, province) {
			p = pullTowardCenterUntilInside(center, p, province)
		}
		centers[i] = clampPointToRect(p, box)
	}
	return centers
}

func radialPhase(items []symbolRadialItem) float64 {
	ids := make([]string, 0, len(items))
	for _, item := range items {
		ids = append(ids, item.id)
	}
	sort.Strings(ids)
	h := fnv.New64a()
	for _, id := range ids {
		_, _ = h.Write([]byte(id))
		_, _ = h.Write([]byte{0})
	}
	const mod = 1_000_000
	return float64(h.Sum64()%mod) / mod * 2 * math.Pi
}

func radialLayoutCenter(box layout.Rect, province [][][2]float64) (point2, bool) {
	boxCenter := point2{x: box.CenterX(), y: box.CenterY()}
	if len(province) == 0 {
		return boxCenter, false
	}
	if pointInProvince(boxCenter, province) {
		return boxCenter, true
	}
	if c, ok := largestRingCentroid(province); ok && pointInRect(c, box) && pointInProvince(c, province) {
		return c, true
	}
	if c, ok := nearestPointInProvinceWithinBox(boxCenter, box, province); ok {
		return c, true
	}
	return boxCenter, false
}

func radialSymbolRect(center point2, loc, totalLoc float64, n int, box layout.Rect) layout.Rect {
	if loc <= 0 {
		loc = 1
	}
	if totalLoc <= 0 {
		totalLoc = loc
	}
	fill := 0.58
	if n > 80 {
		fill = 0.44
	}
	area := box.W * box.H * fill * loc / totalLoc
	side := math.Sqrt(area)
	minSide := math.Min(box.W, box.H) * 0.035
	if minSide < 6 {
		minSide = math.Min(box.W, box.H) * 0.6
	}
	maxSide := math.Min(box.W, box.H) * 0.32
	if maxSide < minSide {
		maxSide = minSide
	}
	side = clampFloat(side, minSide, maxSide)
	aspect := math.Sqrt(box.W / box.H)
	aspect = clampFloat(aspect, 0.75, 1.33)
	w, h := side*aspect, side/aspect
	if w > box.W {
		w = box.W
	}
	if h > box.H {
		h = box.H
	}
	x := clampFloat(center.x-w/2, box.X, box.Right()-w)
	y := clampFloat(center.y-h/2, box.Y, box.Bottom()-h)
	return layout.Rect{X: x, Y: y, W: w, H: h}
}

func pointInRect(p point2, r layout.Rect) bool {
	return p.x >= r.X-1e-6 && p.y >= r.Y-1e-6 && p.x <= r.Right()+1e-6 && p.y <= r.Bottom()+1e-6
}

func clampPointToRect(p point2, r layout.Rect) point2 {
	return point2{
		x: clampFloat(p.x, r.X, r.Right()),
		y: clampFloat(p.y, r.Y, r.Bottom()),
	}
}

func clampFloat(v, lo, hi float64) float64 {
	if hi < lo {
		return lo
	}
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

func pointInProvince(p point2, province [][][2]float64) bool {
	q := [2]float64{p.x, p.y}
	in := false
	for _, ring := range province {
		if len(ring) < 3 {
			continue
		}
		if pointOnRing(q, ring) {
			return true
		}
		if pointInRing(q, ring) {
			in = !in
		}
	}
	return in
}

func pointOnRing(p [2]float64, ring [][2]float64) bool {
	const eps = 1e-6
	for i := range ring {
		a, b := ring[i], ring[(i+1)%len(ring)]
		if distPointSeg(p, a, b) <= eps {
			return true
		}
	}
	return false
}

func largestRingCentroid(province [][][2]float64) (point2, bool) {
	var best [][2]float64
	bestArea := 0.0
	for _, ring := range province {
		if len(ring) < 3 {
			continue
		}
		a := math.Abs(signedRingArea(ring))
		if a > bestArea {
			bestArea = a
			best = ring
		}
	}
	if len(best) == 0 {
		return point2{}, false
	}
	c, ok := areaRingCentroid(best)
	if ok {
		return c, true
	}
	p := ringCentroid(best)
	return point2{x: p[0], y: p[1]}, true
}

func signedRingArea(ring [][2]float64) float64 {
	area2 := 0.0
	for i := range ring {
		a, b := ring[i], ring[(i+1)%len(ring)]
		area2 += a[0]*b[1] - b[0]*a[1]
	}
	return area2 / 2
}

func areaRingCentroid(ring [][2]float64) (point2, bool) {
	area2 := 0.0
	cx, cy := 0.0, 0.0
	for i := range ring {
		a, b := ring[i], ring[(i+1)%len(ring)]
		cross := a[0]*b[1] - b[0]*a[1]
		area2 += cross
		cx += (a[0] + b[0]) * cross
		cy += (a[1] + b[1]) * cross
	}
	if math.Abs(area2) < 1e-9 {
		return point2{}, false
	}
	return point2{x: cx / (3 * area2), y: cy / (3 * area2)}, true
}

func nearestPointInProvinceWithinBox(target point2, box layout.Rect, province [][][2]float64) (point2, bool) {
	const n = 28
	best := point2{}
	bestD := math.Inf(1)
	for gy := 0; gy < n; gy++ {
		y := box.Y + (float64(gy)+0.5)/n*box.H
		for gx := 0; gx < n; gx++ {
			x := box.X + (float64(gx)+0.5)/n*box.W
			p := point2{x: x, y: y}
			if !pointInProvince(p, province) {
				continue
			}
			dx, dy := p.x-target.x, p.y-target.y
			if d := dx*dx + dy*dy; d < bestD {
				bestD = d
				best = p
			}
		}
	}
	if math.IsInf(bestD, 1) {
		return point2{}, false
	}
	return best, true
}

func rayRectExitDistance(origin point2, dx, dy float64, box layout.Rect) float64 {
	const eps = 1e-9
	best := math.Inf(1)
	if dx > eps {
		best = math.Min(best, (box.Right()-origin.x)/dx)
	} else if dx < -eps {
		best = math.Min(best, (box.X-origin.x)/dx)
	}
	if dy > eps {
		best = math.Min(best, (box.Bottom()-origin.y)/dy)
	} else if dy < -eps {
		best = math.Min(best, (box.Y-origin.y)/dy)
	}
	if math.IsInf(best, 1) || best <= 0 {
		return math.Min(box.W, box.H) / 2
	}
	return best
}

func rayProvinceExitDistance(origin point2, dx, dy float64, province [][][2]float64) float64 {
	best := math.Inf(1)
	for _, ring := range province {
		if len(ring) < 3 {
			continue
		}
		for i := range ring {
			if t, ok := raySegmentIntersection(origin, dx, dy, ring[i], ring[(i+1)%len(ring)]); ok && t < best {
				best = t
			}
		}
	}
	if math.IsInf(best, 1) {
		return 0
	}
	return best
}

func raySegmentIntersection(origin point2, dx, dy float64, a, b [2]float64) (float64, bool) {
	const eps = 1e-9
	sx, sy := b[0]-a[0], b[1]-a[1]
	den := cross2(dx, dy, sx, sy)
	if math.Abs(den) < eps {
		return 0, false
	}
	ax, ay := a[0]-origin.x, a[1]-origin.y
	t := cross2(ax, ay, sx, sy) / den
	u := cross2(ax, ay, dx, dy) / den
	if t > 1e-6 && u >= -1e-6 && u <= 1+1e-6 {
		return t, true
	}
	return 0, false
}

func cross2(ax, ay, bx, by float64) float64 {
	return ax*by - ay*bx
}

func pullTowardCenterUntilInside(center, p point2, province [][][2]float64) point2 {
	for i := 0; i < 18; i++ {
		if pointInProvince(p, province) {
			return p
		}
		p = point2{x: (p.x + center.x) / 2, y: (p.y + center.y) / 2}
	}
	return center
}

func isContainerKind(k string) bool {
	switch k {
	case "Struct", "Class", "Interface", "Enum":
		return true
	}
	return false
}

// kindBucket 把无容器符号按 Kind 归组（语言无关；Function/Method 同区、类型同区、常量/变量各一区）。
func kindBucket(k string) string {
	switch k {
	case "Function", "Method":
		return "G:func"
	case "Constant":
		return "G:const"
	case "Variable":
		return "G:var"
	default: // Struct/Class/Interface/Enum/NamedType/TypeAlias/… 无成员的类型
		return "G:type"
	}
}
