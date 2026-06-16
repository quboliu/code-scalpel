package graph

// map_symbol_layout.go：文件内符号布局。
//
// 当前算法是「统一可见符号 + 连接度中心优先 + 确定性均匀扩散 + 路由种子矩形」：
//   ① 容器聚合（语言无关）：方法/成员按 DEFINES/CONTAINS 边聚到它的类/结构体/接口/枚举；
//      容器自身也作为可见符号参与同一套布局，不再使用独立顶部锚点；
//   ② 中心优先：关系连接数(degree)越高越靠近文件色块中心；
//   ③ 均匀扩散：每个 rank 从中心向外扩展，并在多个候选方向里选离已放置点最远的位置；
//   ④ province 裁剪：有文件色块多边形时，用中心射线到边界的距离限制落点，保证 symbol 中心在色块内；
//   ⑤ 种子矩形：每符号输出一个以锚点为中心的路由矩形，LOC 只作轻量缩放，避免大函数破坏均匀性。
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

// symbolLayout 是 arrangeSymbols 产物：可见符号种子矩形（路由用）+ 符号→组映射
// （未来 territory 可聚合到容器/kind 区）+ 容器成员数 + degree/rank。矩形只作种子/路由，不直接画。
type symbolLayout struct {
	seed        map[string]layout.Rect // 可见符号种子矩形（包含有成员的容器符号）
	groupOf     map[string]string      // 符号 → 组 key（"C:容器" / "G:func/type/const/var"），territory 聚合
	memberCount map[string]int         // 容器 id → 文件内成员数
	degree      map[string]int         // 符号 → 关系连接数（与关系路网同源）
	rank        map[string]int         // 符号 → 布局 rank，0 最靠中心
}

// arrangeSymbols 文件内符号布局。container = member_id→container_id（语言无关，来自 DEFINES/CONTAINS）。
func arrangeSymbols(syms []csneo4j.ProjectSymbol, container map[string]string, box layout.Rect) symbolLayout {
	return arrangeSymbolsByDegreeInProvince(syms, container, nil, box, nil)
}

// arrangeSymbolsInProvince 文件内符号布局：
//   - 保留容器聚合和 kind 分组语义；
//   - degree 高的符号优先从中心向外铺开；
//   - province 可用时，用文件色块边界裁剪射线，保证 symbol 中心落在文件色块内；
//   - 无 province 时回退到文件矩形内的确定性中心扩散。
func arrangeSymbolsInProvince(syms []csneo4j.ProjectSymbol, container map[string]string, box layout.Rect, province [][][2]float64) symbolLayout {
	return arrangeSymbolsByDegreeInProvince(syms, container, nil, box, province)
}

func arrangeSymbolsByDegreeInProvince(syms []csneo4j.ProjectSymbol, container map[string]string, degree map[string]int, box layout.Rect, province [][][2]float64) symbolLayout {
	out := symbolLayout{
		seed:        map[string]layout.Rect{},
		groupOf:     map[string]string{},
		memberCount: map[string]int{},
		degree:      map[string]int{},
		rank:        map[string]int{},
	}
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
	// 哪些容器有≥1 成员。容器自身仍作为可见符号参与统一布局。
	usedContainer := map[string]bool{}
	for _, s := range syms {
		if c := containerOf(s.ID); c != "" {
			usedContainer[c] = true
			out.memberCount[c]++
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
	items := make([]symbolLayoutItem, 0, len(syms))
	for _, s := range syms {
		group := kindBucket(s.Kind)
		if c := containerOf(s.ID); c != "" {
			group = "C:" + c
		} else if usedContainer[s.ID] {
			group = "C:" + s.ID
		}
		d := degree[s.ID]
		if d < 0 {
			d = 0
		}
		items = append(items, symbolLayoutItem{
			id:        s.ID,
			kind:      s.Kind,
			name:      s.Name,
			startLine: s.StartLine,
			loc:       loc(s.ID),
			group:     group,
			degree:    d,
		})
	}
	if len(items) == 0 {
		return out
	}
	sort.Slice(items, func(i, j int) bool {
		if items[i].degree != items[j].degree {
			return items[i].degree > items[j].degree
		}
		pi, pj := radialKindPriority(items[i].kind), radialKindPriority(items[j].kind)
		if pi != pj {
			return pi < pj
		}
		if items[i].loc != items[j].loc {
			return items[i].loc > items[j].loc
		}
		if items[i].startLine != items[j].startLine {
			return items[i].startLine < items[j].startLine
		}
		if items[i].name != items[j].name {
			return items[i].name < items[j].name
		}
		return items[i].id < items[j].id
	})
	totalLoc := 0.0
	for i := range items {
		totalLoc += items[i].loc
	}
	if totalLoc <= 0 {
		totalLoc = float64(len(items))
	}
	centers := centerOutSymbolCenters(items, box, province)
	for i, item := range items {
		c := centers[i]
		out.seed[item.id] = symbolSeedRect(c, item.loc, totalLoc, len(items), box)
		out.groupOf[item.id] = item.group
		out.degree[item.id] = item.degree
		out.rank[item.id] = i
	}
	return out
}

type symbolLayoutItem struct {
	id        string
	kind      string
	name      string
	startLine int
	loc       float64
	group     string
	degree    int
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

func centerOutSymbolCenters(items []symbolLayoutItem, box layout.Rect, province [][][2]float64) []point2 {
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
	attempts := centerOutCandidateAttempts(len(items))
	for i := 1; i < len(items); i++ {
		frac := 1.0
		if len(items) > 1 {
			frac = math.Sqrt(float64(i) / float64(len(items)-1))
		}
		best := point2{}
		bestScore := math.Inf(-1)
		found := false
		for a := 0; a < attempts; a++ {
			theta := phase + float64(i-1)*goldenAngle + float64(a)*2*math.Pi/float64(attempts)
			p := centerOutCandidate(center, theta, frac, margin, box, province, useProvince)
			if !validSymbolPoint(p, box, province, useProvince) {
				continue
			}
			score := nearestDistance2(p, centers[:i])
			if score > bestScore {
				best, bestScore, found = p, score, true
			}
		}
		if !found {
			best = centerOutCandidate(center, phase+float64(i-1)*goldenAngle, frac, margin, box, province, useProvince)
		}
		centers[i] = best
	}
	return centers
}

func centerOutCandidateAttempts(n int) int {
	switch {
	case n <= 12:
		return 24
	case n <= 80:
		return 36
	default:
		return 48
	}
}

func centerOutCandidate(center point2, theta, frac, margin float64, box layout.Rect, province [][][2]float64, useProvince bool) point2 {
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
	radius := (limit - margin) * frac * 0.94
	if radius < 0 {
		radius = 0
	}
	p := point2{x: center.x + dx*radius, y: center.y + dy*radius}
	if useProvince && !pointInProvince(p, province) {
		p = pullTowardCenterUntilInside(center, p, province)
	}
	return clampPointToRect(p, box)
}

func validSymbolPoint(p point2, box layout.Rect, province [][][2]float64, useProvince bool) bool {
	if !pointInRect(p, box) {
		return false
	}
	return !useProvince || pointInProvince(p, province)
}

func nearestDistance2(p point2, placed []point2) float64 {
	best := math.Inf(1)
	for _, q := range placed {
		dx, dy := p.x-q.x, p.y-q.y
		if d := dx*dx + dy*dy; d < best {
			best = d
		}
	}
	return best
}

func radialPhase(items []symbolLayoutItem) float64 {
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

func symbolSeedRect(center point2, loc, totalLoc float64, n int, box layout.Rect) layout.Rect {
	if loc <= 0 {
		loc = 1
	}
	if totalLoc <= 0 {
		totalLoc = loc
	}
	if n < 1 {
		n = 1
	}
	base := math.Sqrt(box.W*box.H/float64(n)) * 0.44
	avgLoc := totalLoc / float64(n)
	locScale := math.Sqrt(loc / avgLoc)
	locScale = clampFloat(locScale, 0.75, 1.35)
	side := base * locScale
	minSide := math.Min(box.W, box.H) * 0.025
	if minSide < 6 {
		minSide = math.Min(box.W, box.H) * 0.08
	}
	maxSide := math.Min(box.W, box.H) * 0.22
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
	if room := 2 * math.Min(center.x-box.X, box.Right()-center.x); room > 0 {
		w = math.Min(w, room)
	}
	if room := 2 * math.Min(center.y-box.Y, box.Bottom()-center.y); room > 0 {
		h = math.Min(h, room)
	}
	x := center.x - w/2
	y := center.y - h/2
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
