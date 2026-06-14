package graph

import (
	"math"
	"sort"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// map_layout.go：容器内部"按调用关系分层"布局（ADR 0023 布局深化）。取代 treemap 密铺——
// 节点按调用流向分层铺开（调用方在上、被调用方在下），层间留走线道给正交箭头。简化 Sugiyama：
// 破环 → 最长路分层 → 层内 barycenter 定序 → 网格定位 → 缩放填进给定 bounds。确定性（按 id）。
// 文件内函数、模块内文件共用。

type layeredOpts struct {
	gapXFrac float64 // 列间走线道占比（相对单元宽）
	gapYFrac float64 // 层间走线道占比（相对单元高）
	pad      float64 // bounds 内边距（世界单位）
}

func defaultLayeredOpts() layeredOpts {
	return layeredOpts{gapXFrac: 0.45, gapYFrac: 0.7, pad: 10}
}

// layeredLayout 把有向图（ids + 有向 edges[src,dst]）按调用流向分层布局进 bounds，返回 id->Rect。
// 节点单元等大（流程图观感），层间/列间留空作走线道。无边时退化为单行/紧凑网格。
func layeredLayout(ids []string, edges [][2]string, bounds layout.Rect, opts layeredOpts) map[string]layout.Rect {
	out := make(map[string]layout.Rect, len(ids))
	n := len(ids)
	if n == 0 || bounds.W <= 0 || bounds.H <= 0 {
		return out
	}
	inner := insetRect(bounds, opts.pad)
	if inner.W <= 0 || inner.H <= 0 {
		inner = bounds
	}
	if n == 1 {
		out[ids[0]] = inner
		return out
	}

	sortedIDs := append([]string(nil), ids...)
	sort.Strings(sortedIDs)
	idx := make(map[string]int, n)
	for i, id := range sortedIDs {
		idx[id] = i
	}

	// 去重有效边。
	type ie struct{ u, v int }
	seen := map[[2]int]bool{}
	es := make([]ie, 0, len(edges))
	adjAll := make([][]int, n)
	for _, ed := range edges {
		u, ok1 := idx[ed[0]]
		v, ok2 := idx[ed[1]]
		if !ok1 || !ok2 || u == v || seen[[2]int{u, v}] {
			continue
		}
		seen[[2]int{u, v}] = true
		es = append(es, ie{u, v})
		adjAll[u] = append(adjAll[u], v)
	}
	for i := range adjAll {
		sort.Ints(adjAll[i])
	}

	// 破环：DFS 标记后向边（指向栈上祖先），分层时忽略。
	state := make([]int, n) // 0 未访问 1 在栈 2 完成
	isBack := map[[2]int]bool{}
	var dfs func(u int)
	dfs = func(u int) {
		state[u] = 1
		for _, v := range adjAll[u] {
			switch state[v] {
			case 1:
				isBack[[2]int{u, v}] = true
			case 0:
				dfs(v)
			}
		}
		state[u] = 2
	}
	for i := 0; i < n; i++ {
		if state[i] == 0 {
			dfs(i)
		}
	}

	// 前向 DAG + 最长路分层（Kahn 拓扑）。
	adj := make([][]int, n)
	indeg := make([]int, n)
	parents := make([][]int, n)
	for _, x := range es {
		if isBack[[2]int{x.u, x.v}] {
			continue
		}
		adj[x.u] = append(adj[x.u], x.v)
		parents[x.v] = append(parents[x.v], x.u)
		indeg[x.v]++
	}
	layerOf := make([]int, n)
	tin := append([]int(nil), indeg...)
	queue := make([]int, 0, n)
	for i := 0; i < n; i++ {
		if tin[i] == 0 {
			queue = append(queue, i)
		}
	}
	sort.Ints(queue)
	for len(queue) > 0 {
		u := queue[0]
		queue = queue[1:]
		for _, v := range adj[u] {
			if layerOf[v] < layerOf[u]+1 {
				layerOf[v] = layerOf[u] + 1
			}
			tin[v]--
			if tin[v] == 0 {
				queue = append(queue, v)
				sort.Ints(queue)
			}
		}
	}

	maxLayer := 0
	for i := 0; i < n; i++ {
		if layerOf[i] > maxLayer {
			maxLayer = layerOf[i]
		}
	}
	layers := make([][]int, maxLayer+1)
	for i := 0; i < n; i++ {
		layers[layerOf[i]] = append(layers[layerOf[i]], i)
	}
	// 层内定序：初值按 id，再一趟 barycenter（按父节点位置）降低交叉。
	pos := make([]int, n)
	for _, L := range layers {
		sort.Ints(L)
		for p, v := range L {
			pos[v] = p
		}
	}
	for li := 1; li <= maxLayer; li++ {
		L := layers[li]
		sort.SliceStable(L, func(a, b int) bool {
			return barycenter(L[a], parents, pos) < barycenter(L[b], parents, pos)
		})
		for p, v := range L {
			pos[v] = p
		}
		layers[li] = L
	}

	// 行化：每层按 targetCols 切成网格行——宽层换行、无边(单层)退化为紧凑网格，避免"一条贴满
	// 整宽的细行 + 大片留白"（典型：互不调用的工具/DTO 函数堆）。targetCols 据 box 长宽比让单元近方形。
	boxAspect := inner.W / inner.H
	if boxAspect < 0.25 {
		boxAspect = 0.25
	}
	targetCols := int(math.Round(math.Sqrt(float64(n) * boxAspect)))
	if targetCols < 1 {
		targetCols = 1
	}
	gridRows := make([][]int, 0, n)
	for _, L := range layers {
		for i := 0; i < len(L); i += targetCols {
			end := i + targetCols
			if end > len(L) {
				end = len(L)
			}
			gridRows = append(gridRows, L[i:end])
		}
	}
	rows := len(gridRows)
	maxCols := 1
	for _, gr := range gridRows {
		if len(gr) > maxCols {
			maxCols = len(gr)
		}
	}
	cellW := inner.W / (float64(maxCols) + float64(maxCols+1)*opts.gapXFrac)
	cellH := inner.H / (float64(rows) + float64(rows+1)*opts.gapYFrac)
	// 夹紧长宽比，避免盒子过高/过扁（贴近设计图的方块观感）。
	if cellH > cellW*1.5 {
		cellH = cellW * 1.5
	}
	if cellW > cellH*2.2 {
		cellW = cellH * 2.2
	}
	if cellW < 1 {
		cellW = 1
	}
	if cellH < 1 {
		cellH = 1
	}
	gapX := cellW * opts.gapXFrac
	gapY := cellH * opts.gapYFrac
	// 内容可能小于 inner（夹紧后），整体居中。
	contentH := float64(rows)*cellH + float64(rows+1)*gapY
	offY := inner.Y + math.Max(0, (inner.H-contentH)/2)
	contentW := float64(maxCols)*cellW + float64(maxCols-1)*gapX
	offX := inner.X + math.Max(0, (inner.W-contentW)/2)
	for ri, gr := range gridRows {
		count := len(gr)
		// 整列居中：短行按**整数列**偏移居中（非像素居中），让所有房间落在统一列格
		// x = offX + col*(cellW+gapX) —— 文件内街道网格路由（map_router.go）赖此对齐。
		startCol := (maxCols - count) / 2
		startX := offX + float64(startCol)*(cellW+gapX)
		y := offY + gapY + float64(ri)*(cellH+gapY)
		for ci, v := range gr {
			x := startX + float64(ci)*(cellW+gapX)
			out[sortedIDs[v]] = layout.Rect{X: x, Y: y, W: cellW, H: cellH}
		}
	}
	return out
}

func barycenter(v int, parents [][]int, pos []int) float64 {
	ps := parents[v]
	if len(ps) == 0 {
		return float64(pos[v])
	}
	s := 0
	for _, p := range ps {
		s += pos[p]
	}
	return float64(s) / float64(len(ps))
}

// routeOrthogonal 求 u→v 的正交折线（Manhattan，走层间道）：前向 = u 底 → 中线 → v 顶；
// 回边/同层 = u 顶 → 绕上 → v 底。末点为 v 的接入点（前端在末段画箭头）。
func routeOrthogonal(u, v layout.Rect) [][2]float64 {
	ux := u.CenterX()
	vx := v.CenterX()
	if v.Y >= u.Bottom()-1e-6 { // 前向：v 在 u 下方
		midY := (u.Bottom() + v.Y) / 2
		return [][2]float64{{ux, u.Bottom()}, {ux, midY}, {vx, midY}, {vx, v.Y}}
	}
	// 回边/同层：从 u 顶绕到 v 底。
	midY := math.Min(u.Y, v.Bottom()) - math.Max(u.H, v.H)*0.45
	return [][2]float64{{ux, u.Y}, {ux, midY}, {vx, midY}, {vx, v.Bottom()}}
}
