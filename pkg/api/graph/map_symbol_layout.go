package graph

// map_symbol_layout.go：文件内符号布局。
//
// 当前算法是「统一可见符号 + 连接度中心优先 + 确定性均匀扩散 + 路由种子矩形」：
//   ① 容器聚合（语言无关）：方法/成员按 DEFINES/CONTAINS 边聚到它的类/结构体/接口/枚举；
//      容器自身也作为可见符号参与同一套布局，不再使用独立顶部锚点；
//   ② 中心优先：关系连接数(degree)越高越靠近文件色块中心；
//   ③ 均匀扩散：每个 rank 从中心向外扩展，并在多个候选方向里选离已放置点最远的位置；
//   ④ province 裁剪：有文件色块多边形时，用中心射线到边界的距离限制落点，保证 symbol 中心在色块内，
//      并尽量满足调用方传入的边界安全距；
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
	seed           map[string]layout.Rect // 可见符号种子矩形（包含有成员的容器符号）
	anchor         map[string]point2      // 符号真实锚点；新 FileRegion 主链路以此为准
	groupOf        map[string]string      // 符号 → 组 key（"C:容器" / "G:func/type/const/var"），territory 聚合
	memberCount    map[string]int         // 容器 id → 文件内成员数
	degree         map[string]int         // 符号 → 关系连接数（与关系路网同源）
	rank           map[string]int         // 符号 → 布局 rank，0 最靠中心
	nearestSpacing map[string]float64     // 符号 → 到更高优先级已放置符号的最近距离；首个符号为 +Inf
	visibilityRank map[string]int         // 符号 → 显式显示优先级，数值越高越优先
}

type symbolLayoutOptions struct {
	minBoundaryClearance float64
}

// arrangeSymbols 文件内符号布局。container = member_id→container_id（语言无关，来自 DEFINES/CONTAINS）。
func arrangeSymbols(syms []csneo4j.ProjectSymbol, container map[string]string, box layout.Rect) symbolLayout {
	return arrangeSymbolsInRegion(syms, container, nil, newFileRegion("", box, nil))
}

func arrangeSymbolsInRegion(syms []csneo4j.ProjectSymbol, container map[string]string, degree map[string]int, region FileRegion) symbolLayout {
	return arrangeSymbolsInRegionWithOptions(syms, container, degree, region, symbolLayoutOptions{})
}

func arrangeSymbolsInRegionWithOptions(syms []csneo4j.ProjectSymbol, container map[string]string, degree map[string]int, region FileRegion, opts symbolLayoutOptions) symbolLayout {
	out := symbolLayout{
		seed:           map[string]layout.Rect{},
		anchor:         map[string]point2{},
		groupOf:        map[string]string{},
		memberCount:    map[string]int{},
		degree:         map[string]int{},
		rank:           map[string]int{},
		nearestSpacing: map[string]float64{},
		visibilityRank: map[string]int{},
	}
	if len(syms) == 0 || region.Area <= 0 {
		return out
	}
	byID := make(map[string]csneo4j.ProjectSymbol, len(syms))
	idset := make(map[string]bool, len(syms))
	for _, s := range syms {
		byID[s.ID] = s
		idset[s.ID] = true
	}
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
			id:          s.ID,
			kind:        s.Kind,
			name:        s.Name,
			startLine:   s.StartLine,
			loc:         loc(s.ID),
			group:       group,
			degree:      d,
			isContainer: usedContainer[s.ID],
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
	placement := centerOutSymbolPlacementInRegion(items, region, opts.minBoundaryClearance)
	for i, item := range items {
		c := placement.centers[i]
		out.anchor[item.id] = c
		out.seed[item.id] = symbolSeedRectInRegion(c, item.loc, totalLoc, len(items), region)
		out.groupOf[item.id] = item.group
		out.degree[item.id] = item.degree
		out.rank[item.id] = i
		out.nearestSpacing[item.id] = placement.nearestSpacing[i]
		out.visibilityRank[item.id] = symbolVisibilityRank(item.degree, i, item.loc, item.isContainer)
	}
	return out
}

type symbolLayoutItem struct {
	id          string
	kind        string
	name        string
	startLine   int
	loc         float64
	group       string
	degree      int
	isContainer bool
}

func symbolVisibilityRank(degree, layoutRank int, loc float64, isContainer bool) int {
	if degree < 0 {
		degree = 0
	}
	if layoutRank < 0 {
		layoutRank = 100000
	}
	if loc < 1 || math.IsNaN(loc) || math.IsInf(loc, 0) {
		loc = 1
	}
	score := degree*100_000_000 + (100_000-layoutRank)*100 + int(math.Ceil(loc))
	if isContainer {
		score += 1_000
	}
	return score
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

type symbolPlacement struct {
	centers        []point2
	nearestSpacing []float64
}

func centerOutSymbolPlacementInRegion(items []symbolLayoutItem, region FileRegion, minBoundaryClearance float64) symbolPlacement {
	centers := make([]point2, len(items))
	nearestSpacing := make([]float64, len(items))
	if len(items) == 0 {
		return symbolPlacement{centers: centers, nearestSpacing: nearestSpacing}
	}
	center := region.VisualCenter
	centers[0] = center
	nearestSpacing[0] = math.Inf(1)
	phase := radialPhase(items)
	spacing := math.Sqrt(region.Area / float64(len(items)))
	if spacing <= 0 || math.IsNaN(spacing) || math.IsInf(spacing, 0) {
		spacing = math.Max(math.Min(region.BBox.W, region.BBox.H)/math.Sqrt(float64(len(items))), 1)
	}
	clearance := math.Min(spacing*0.28, math.Max(region.InRadius*0.35, 1))
	if minBoundaryClearance > clearance && !math.IsNaN(minBoundaryClearance) && !math.IsInf(minBoundaryClearance, 0) {
		clearance = minBoundaryClearance
	}
	if maxClearance := region.InRadius * 0.96; maxClearance > 0 && clearance > maxClearance {
		clearance = maxClearance
	}
	if clearance < 1 {
		clearance = 1
	}
	attempts := centerOutCandidateAttempts(len(items))
	for i := 1; i < len(items); i++ {
		radius := spacing * math.Sqrt(float64(i)) * 0.92
		best := point2{}
		bestScore := math.Inf(-1)
		fallback := point2{}
		fallbackScore := math.Inf(-1)
		hasFallback := false
		found := false
		for a := 0; a < attempts; a++ {
			theta := phase + float64(i)*goldenAngle + float64(a)*2*math.Pi/float64(attempts)
			raw := point2{x: center.x + math.Cos(theta)*radius, y: center.y + math.Sin(theta)*radius}
			p := region.InsetFromBoundary(center, raw, clearance)
			if !region.Contains(p) {
				continue
			}
			boundaryD := region.DistanceToBoundary(p)
			score := nearestDistance2(p, centers[:i])
			// 轻微奖励远离中心，避免大量外圈候选被拉回同一内点。
			dc := (p.x-center.x)*(p.x-center.x) + (p.y-center.y)*(p.y-center.y)
			score += dc * 0.015
			// InsetFromBoundary 沿中心射线内缩；凹形/角落场景仍可能离其它边太近。
			// 正式候选必须满足“最近边界距离”安全距，不满足者只可作为兜底。
			if boundaryD+1e-6 < clearance {
				fs := boundaryD*1_000_000 + score
				if fs > fallbackScore {
					fallback, fallbackScore, hasFallback = p, fs, true
				}
				continue
			}
			if score > bestScore {
				best, bestScore, found = p, score, true
			}
		}
		if !found {
			if hasFallback {
				best = fallback
			} else {
				theta := phase + float64(i)*goldenAngle
				raw := point2{x: center.x + math.Cos(theta)*radius, y: center.y + math.Sin(theta)*radius}
				best = region.InsetFromBoundary(center, raw, clearance)
			}
		}
		if region.DistanceToBoundary(best)+1e-6 < clearance && region.DistanceToBoundary(center)+1e-6 >= clearance {
			best = pullTowardRegionCenterUntilClearance(center, best, clearance, region)
		}
		centers[i] = best
		nearestSpacing[i] = math.Sqrt(nearestDistance2(best, centers[:i]))
	}
	return symbolPlacement{centers: centers, nearestSpacing: nearestSpacing}
}

func pullTowardRegionCenterUntilClearance(center, p point2, clearance float64, fr FileRegion) point2 {
	best := p
	bestD := fr.DistanceToBoundary(p)
	for i := 0; i < 32; i++ {
		if fr.Contains(p) {
			if d := fr.DistanceToBoundary(p); d > bestD {
				best, bestD = p, d
			}
			if bestD+1e-6 >= clearance {
				return best
			}
		}
		p = point2{x: (p.x + center.x) / 2, y: (p.y + center.y) / 2}
	}
	return best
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

func symbolSeedRectInRegion(center point2, loc, totalLoc float64, n int, region FileRegion) layout.Rect {
	if loc <= 0 {
		loc = 1
	}
	if totalLoc <= 0 {
		totalLoc = loc
	}
	if n < 1 {
		n = 1
	}
	base := math.Sqrt(region.Area/float64(n)) * 0.28
	avgLoc := totalLoc / float64(n)
	locScale := math.Sqrt(loc / avgLoc)
	locScale = clampFloat(locScale, 0.75, 1.25)
	side := base * locScale
	limit := region.DistanceToBoundary(center) * 1.6
	if limit > 0 && !math.IsInf(limit, 0) && !math.IsNaN(limit) {
		side = math.Min(side, limit)
	}
	minSide := math.Max(math.Sqrt(region.Area/float64(n))*0.08, 2)
	maxSide := math.Max(math.Sqrt(region.Area/float64(n))*0.42, minSide)
	side = clampFloat(side, minSide, maxSide)
	return layout.Rect{X: center.x - side/2, Y: center.y - side/2, W: side, H: side}
}

func pointInRect(p point2, r layout.Rect) bool {
	return p.x >= r.X-1e-6 && p.y >= r.Y-1e-6 && p.x <= r.Right()+1e-6 && p.y <= r.Bottom()+1e-6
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
