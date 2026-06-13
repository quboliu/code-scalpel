package layout

import (
	"math"
	"sort"
)

// cartResult 是两级嵌套 cartogram（D3）的产物。
type cartResult struct {
	Nodes       map[string]PositionedNode
	Communities []Community
	Blocks      []FileBlock
}

// fileGroup 是一个文件街区的节点聚合（文件节点 + 其符号节点）。
type fileGroup struct {
	fileID    string
	packageID string
	fileNode  *Node
	symbols   []Node
}

// localComm 是社区在本地坐标系（原点 0,0）排完街区后的中间态。
type localComm struct {
	id     string
	blocks []FileBlock
	bbox   Rect // 街区 bbox（本地坐标）
	plot   Rect // 含街道 + 边距 + 余量的地块（本地坐标，原点对齐 0,0）
	stat   Community
}

// areaTierFactors 是 5 档面积量化的相对面积系数（D3）。地标位置稳定优先于
// 面积精确：符号数落在同一档 → 面积不变 → 不触发重排。
var areaTierFactors = [5]float64{1, 2, 4, 8, 16}

// quantizeAreaTier 把符号数映射到 1..5 档。
func quantizeAreaTier(symbolCount int) int {
	switch {
	case symbolCount <= 2:
		return 1
	case symbolCount <= 6:
		return 2
	case symbolCount <= 15:
		return 3
	case symbolCount <= 40:
		return 4
	default:
		return 5
	}
}

// cartogramLayout 自内向外定面积（D3）：
//  1. 包内文件 squarified treemap 排街区（面积 5 档量化 + 街道 gutter）；
//  2. 社区地块面积 = 街区 bbox + 街道 + 边距 + 20% 余量，自下而上撑出；
//  3. 社区间 squarified treemap 排布，序列按 Louvain 跨区流量邻接排序（相对方位）。
func cartogramLayout(nodes map[string]Node, communities []Community, nodeCommunity map[string]string, edges []Edge, opts Options) cartResult {
	// 分组：每社区的文件 → 该文件的符号节点；以及社区级容器节点（包/模块）。
	filesByComm := map[string][]*fileGroup{}
	fileIndex := map[string]map[string]*fileGroup{}
	pkgNodesByComm := map[string][]Node{}

	for _, n := range nodes {
		commID := nodeCommunity[n.ID]
		if commID == "" {
			commID = "c0000"
		}
		if n.Kind == KindPackage || n.Kind == KindModule {
			pkgNodesByComm[commID] = append(pkgNodesByComm[commID], n)
			continue
		}
		fileID := canonicalFile(n)
		if fileIndex[commID] == nil {
			fileIndex[commID] = map[string]*fileGroup{}
		}
		fg := fileIndex[commID][fileID]
		if fg == nil {
			fg = &fileGroup{fileID: fileID, packageID: canonicalPackage(n)}
			fileIndex[commID][fileID] = fg
			filesByComm[commID] = append(filesByComm[commID], fg)
		}
		if n.Kind == KindFile {
			nn := n
			fg.fileNode = &nn
		} else {
			fg.symbols = append(fg.symbols, n)
		}
	}

	// 每社区先在本地坐标系（原点 0,0）排出街区 + 计算地块尺寸。
	commByID := map[string]Community{}
	for _, c := range communities {
		commByID[c.ID] = c
	}

	locals := make([]*localComm, 0, len(filesByComm))
	commIDs := make([]string, 0, len(filesByComm))
	for id := range filesByComm {
		commIDs = append(commIDs, id)
	}
	// 包含只有包节点、无文件的社区
	for id := range pkgNodesByComm {
		if _, ok := filesByComm[id]; !ok {
			commIDs = append(commIDs, id)
		}
	}
	sort.Strings(commIDs)

	for _, commID := range commIDs {
		groups := filesByComm[commID]
		sort.Slice(groups, func(i, j int) bool { return groups[i].fileID < groups[j].fileID })

		items := make([]sqItem, 0, len(groups))
		blockMeta := make([]FileBlock, 0, len(groups))
		for _, g := range groups {
			symCount := len(g.symbols)
			tier := quantizeAreaTier(symCount)
			tierArea := areaTierFactors[tier-1] * opts.FileWidth * opts.FileWidth
			// 物理下界：街区必须容纳符号网格（z2 清单展示 + z3 预留）。
			cols := int(math.Ceil(math.Sqrt(float64(maxInt(1, symCount)))))
			rows := int(math.Ceil(float64(maxInt(1, symCount)) / float64(maxInt(1, cols))))
			minW := math.Max(opts.FileWidth, float64(cols)*opts.SymbolWidth+48)
			minH := 86 + float64(rows)*opts.SymbolHeight
			area := math.Max(tierArea, minW*minH)
			items = append(items, sqItem{key: g.fileID, area: area, minW: minW, minH: minH})
			blockMeta = append(blockMeta, FileBlock{
				FileID:      g.fileID,
				CommunityID: commID,
				PackageID:   g.packageID,
				SymbolCount: symCount,
				AreaTier:    tier,
			})
		}

		// squarified treemap 容器：总面积 + 街道余量，黄金比宽高。
		totalArea := 0.0
		for _, it := range items {
			totalArea += it.area
		}
		if totalArea <= 0 {
			totalArea = opts.FileWidth * opts.FileWidth
		}
		// 容器仅承载块面积，街道 gutter 在 squarify 后由各街区内缩半格让出。
		container := Rect{X: 0, Y: 0}
		container.W = math.Sqrt(totalArea) * 1.15
		container.H = totalArea / math.Max(container.W, 1)
		if container.H <= 0 {
			container.H = container.W
		}

		rects := squarify(items, container)

		blocks := make([]FileBlock, 0, len(blockMeta))
		bbox := Rect{X: math.Inf(1), Y: math.Inf(1), W: 0, H: 0}
		maxR, maxB := math.Inf(-1), math.Inf(-1)
		for i := range blockMeta {
			r := rects[i]
			// 内缩半个街道 gutter，留出街区间街道。squarify 单元已两两精确铺满，
			// 四周各内缩半格 → 相邻街区间隔一整条街道，绝不重叠（D10 几何前提）。
			// 不再按 minW/minH 撑大单元（会破坏不重叠铺砌）；最小面积已在容器
			// 尺寸里通过 area=max(tierArea, minW*minH) 保证。
			half := math.Min(opts.StreetGutter/2, math.Min(r.W, r.H)/3)
			r.X += half
			r.Y += half
			r.W -= 2 * half
			r.H -= 2 * half
			b := blockMeta[i]
			b.Rect = r
			b.InteriorAnchorX = r.CenterX()
			b.InteriorAnchorY = r.CenterY()
			blocks = append(blocks, b)
			bbox.X = math.Min(bbox.X, r.X)
			bbox.Y = math.Min(bbox.Y, r.Y)
			maxR = math.Max(maxR, r.Right())
			maxB = math.Max(maxB, r.Bottom())
		}
		if len(blocks) == 0 {
			bbox = Rect{X: 0, Y: 0, W: opts.FileWidth, H: opts.FileWidth}
		} else {
			bbox.W = maxR - bbox.X
			bbox.H = maxB - bbox.Y
		}

		// 地块面积自下而上撑出：bbox + 边距 + 20% 余量（D3）。
		slack := math.Sqrt(1 + opts.AreaSlack) // 线性维度放大以达到面积余量
		plotW := bbox.W*slack + 2*opts.CommunityMargin
		plotH := bbox.H*slack + 2*opts.CommunityMargin
		plot := Rect{X: 0, Y: 0, W: plotW, H: plotH}

		locals = append(locals, &localComm{
			id:     commID,
			blocks: blocks,
			bbox:   bbox,
			plot:   plot,
			stat:   commByID[commID],
		})
	}

	// 社区间布局：序列按邻接流量排序（Louvain 相对方位），再用 shelf-pack 把
	// 内容驱动的「刚性」地块矩形逐个铺入，行间留社区走廊。地块尺寸由内层 treemap
	// 撑出（cartogram 自内向外），外层只负责无重叠铺砌 + 保持邻接相对方位。
	order := communityAdjacencyOrder(locals, edges, nodeCommunity)
	localByID := map[string]*localComm{}
	for _, lc := range locals {
		localByID[lc.id] = lc
	}
	ordered := make([]*localComm, 0, len(order))
	for _, id := range order {
		ordered = append(ordered, localByID[id])
	}

	// 行宽目标：使整体包络接近正方形（问题三：原 *1.3 把行撑宽 30%，碎小社区排
	// 成整齐长条行，城市感弱）。目标 = max(最宽地块, sqrt(总地块面积))：sqrt(总面积)
	// 是近方形装箱的理论行宽，再以最宽地块兜底保证巨型社区独占整行不被强行换行。
	corridor := opts.CommunityMargin
	// 含走廊的有效面积：每个地块在 x/y 各占 plot+corridor，按含走廊面积估算行宽
	// 才能在「等大碎块」与「大区+碎块」两种分布下都贴近正方形（只算裸地块面积会
	// 低估走廊占用 → 行偏窄 → 整体偏高）。
	totalEffArea := 0.0
	maxPlotW := 0.0
	for _, lc := range ordered {
		totalEffArea += (lc.plot.W + corridor) * (lc.plot.H + corridor)
		maxPlotW = math.Max(maxPlotW, lc.plot.W)
	}
	rowWidthTarget := math.Max(maxPlotW+corridor, math.Sqrt(totalEffArea))
	if rowWidthTarget <= 0 {
		rowWidthTarget = opts.CommunityGap
	}

	// 行内地块按高度居中对齐（城市感：行不再是顶边对齐的「书架」，矮社区在行内
	// 上下居中，整体更像聚簇街区而非一字排开的货架）。先定行成员与行高，再落位。
	type rowPlan struct {
		members []int
		height  float64
	}
	var rows []rowPlan
	cur := rowPlan{}
	cx := 0.0
	for i, lc := range ordered {
		if cx > 0 && cx+lc.plot.W > rowWidthTarget {
			rows = append(rows, cur)
			cur = rowPlan{}
			cx = 0
		}
		cur.members = append(cur.members, i)
		cur.height = math.Max(cur.height, lc.plot.H)
		cx += lc.plot.W + corridor
	}
	if len(cur.members) > 0 {
		rows = append(rows, cur)
	}

	placed := make([]Rect, len(ordered)) // 每个社区地块的世界坐标矩形
	cy := 0.0
	for _, row := range rows {
		rx := 0.0
		for _, i := range row.members {
			lc := ordered[i]
			// 行内竖直居中：矮地块在行高内上下居中。
			placed[i] = Rect{X: rx, Y: cy + (row.height-lc.plot.H)/2, W: lc.plot.W, H: lc.plot.H}
			rx += lc.plot.W + corridor
		}
		cy += row.height + corridor
	}

	// 灌入世界坐标。
	out := make(map[string]PositionedNode, len(nodes))
	allBlocks := make([]FileBlock, 0)
	outComms := make([]Community, 0, len(ordered))
	// 街区填充比例：地块内部（去掉四周 CommunityMargin）= bbox*slack，故把街区
	// 整体等比放大 slack 倍即可严格填满内部，slack 余量化为均匀分摊的街道/呼吸
	// 空间，而非全堆右下（问题二：原先只平移不缩放 → 余量全压一侧）。各向同性
	// 缩放保持街区不重叠与宽高比不失真，且只放大（slack≥1）不破坏符号容纳下界。
	slack := math.Sqrt(1 + opts.AreaSlack)
	for i := range ordered {
		lc := ordered[i]
		plot := placed[i]
		// 街区本地 bbox 左上角 → 地块内边距处，并按 slack 等比放大填满内部。
		scaleRect := func(r Rect) Rect {
			return Rect{
				X: plot.X + opts.CommunityMargin + (r.X-lc.bbox.X)*slack,
				Y: plot.Y + opts.CommunityMargin + (r.Y-lc.bbox.Y)*slack,
				W: r.W * slack,
				H: r.H * slack,
			}
		}

		groups := filesByComm[lc.id]
		groupByFile := map[string]*fileGroup{}
		for _, g := range groups {
			groupByFile[g.fileID] = g
		}

		for _, b := range lc.blocks {
			b.Rect = scaleRect(b.Rect)
			b.InteriorAnchorX = b.Rect.CenterX()
			b.InteriorAnchorY = b.Rect.CenterY()
			allBlocks = append(allBlocks, b)
			placeBlockNodes(out, b, groupByFile[b.FileID], opts)
		}

		// 包/模块节点：放在社区地块顶部边距带（level community）。
		pkgs := pkgNodesByComm[lc.id]
		sortNodes(pkgs)
		for j, n := range pkgs {
			out[n.ID] = PositionedNode{
				ID: n.ID,
				X:  plot.X + opts.CommunityMargin + float64(j%8)*opts.FileWidth,
				// 顶部边距带内逐行向下排（+），原先用减号会让 j>=8 的包跑到
				// 地块上缘之外（y 向下坐标系，问题二附带 bug）。
				Y:           plot.Y + opts.CommunityMargin/2 + float64(j/8)*opts.SymbolHeight,
				CommunityID: lc.id,
				FileID:      "",
				PackageID:   canonicalPackage(n),
				Level:       LevelCommunity,
			}
		}

		comm := lc.stat
		comm.ID = lc.id
		comm.Bounds = plot
		comm.AnchorX = plot.CenterX()
		comm.AnchorY = plot.CenterY()
		outComms = append(outComms, comm)
	}

	sort.Slice(allBlocks, func(i, j int) bool {
		if allBlocks[i].CommunityID != allBlocks[j].CommunityID {
			return allBlocks[i].CommunityID < allBlocks[j].CommunityID
		}
		return allBlocks[i].FileID < allBlocks[j].FileID
	})
	sort.Slice(outComms, func(i, j int) bool { return outComms[i].ID < outComms[j].ID })

	return cartResult{Nodes: out, Communities: outComms, Blocks: allBlocks}
}

// placeBlockNodes 在一个街区矩形内放置文件节点（顶部）+ 符号网格（z2 清单 / z3 预留）。
func placeBlockNodes(out map[string]PositionedNode, b FileBlock, g *fileGroup, opts Options) {
	if g == nil {
		return
	}
	if g.fileNode != nil {
		out[g.fileNode.ID] = PositionedNode{
			ID:          g.fileNode.ID,
			X:           b.Rect.CenterX(),
			Y:           b.Rect.Y + 28,
			CommunityID: b.CommunityID,
			FileID:      b.FileID,
			PackageID:   b.PackageID,
			Level:       LevelFile,
		}
	}
	symbols := append([]Node(nil), g.symbols...)
	sortNodes(symbols)
	cols := int(math.Max(1, math.Floor((b.Rect.W-48)/opts.SymbolWidth)))
	for i, n := range symbols {
		col := i % cols
		row := i / cols
		out[n.ID] = PositionedNode{
			ID:          n.ID,
			X:           b.Rect.X + 24 + float64(col)*opts.SymbolWidth,
			Y:           b.Rect.Y + 76 + float64(row)*opts.SymbolHeight,
			CommunityID: b.CommunityID,
			FileID:      b.FileID,
			PackageID:   b.PackageID,
			Level:       LevelSymbol,
		}
	}
}

// communityAdjacencyOrder 用跨区流量做贪心邻接排序，让强连接社区在
// treemap 序列中相邻 → 世界坐标上也相邻（近似 Louvain 相对方位）。确定性。
func communityAdjacencyOrder(locals []*localComm, edges []Edge, nodeCommunity map[string]string) []string {
	flow := map[string]map[string]int{}
	addFlow := func(a, b string) {
		if a == "" || b == "" || a == b {
			return
		}
		if flow[a] == nil {
			flow[a] = map[string]int{}
		}
		flow[a][b]++
	}
	// edges 携带的是节点 ID；映射到社区需要 nodeCommunity。
	for _, e := range edges {
		a := nodeCommunity[e.SourceID]
		b := nodeCommunity[e.TargetID]
		addFlow(a, b)
		addFlow(b, a)
	}

	remaining := map[string]bool{}
	ids := make([]string, 0, len(locals))
	sizeByID := map[string]float64{}
	for _, lc := range locals {
		remaining[lc.id] = true
		ids = append(ids, lc.id)
		sizeByID[lc.id] = lc.plot.W * lc.plot.H
	}
	// 起点：面积最大者，平局按 ID。
	sort.Slice(ids, func(i, j int) bool {
		if sizeByID[ids[i]] != sizeByID[ids[j]] {
			return sizeByID[ids[i]] > sizeByID[ids[j]]
		}
		return ids[i] < ids[j]
	})

	order := make([]string, 0, len(ids))
	placed := map[string]bool{}
	for _, start := range ids {
		if placed[start] {
			continue
		}
		// 新连通块起点
		order = append(order, start)
		placed[start] = true
		delete(remaining, start)
		for len(remaining) > 0 {
			best := ""
			bestFlow := -1
			last := order[len(order)-1]
			for cand := range remaining {
				f := flow[last][cand]
				if f > bestFlow || (f == bestFlow && (best == "" || cand < best)) {
					best = cand
					bestFlow = f
				}
			}
			if best == "" || bestFlow <= 0 {
				break // 与当前块无连接，回外层取下一个最大未放置社区
			}
			order = append(order, best)
			placed[best] = true
			delete(remaining, best)
		}
	}
	return order
}

// sqItem 是 squarified treemap 的输入项。
type sqItem struct {
	key  string
	area float64
	minW float64
	minH float64
}

// sqEntry 是 squarify 内部条目，area 已缩放到容器面积空间。
type sqEntry struct {
	idx  int
	area float64
}

// squarify 是经典 squarified treemap：把 items 按面积铺入 container，
// 输出与 items 同序的矩形，尽量贴近正方形以降低长宽比。确定性。
// 内部全程使用「已缩放到容器面积」的 area（sum(area)==container 面积）。
func squarify(items []sqItem, container Rect) []Rect {
	out := make([]Rect, len(items))
	if len(items) == 0 {
		return out
	}
	containerArea := math.Max(container.W*container.H, 1)
	totalArea := 0.0
	for _, it := range items {
		totalArea += math.Max(it.area, 1)
	}
	scale := containerArea / totalArea

	all := make([]sqEntry, len(items))
	for i, it := range items {
		all[i] = sqEntry{idx: i, area: math.Max(it.area, 1) * scale}
	}
	// 面积降序（squarified 标准前置排序），平局按 key 稳定。
	sort.SliceStable(all, func(i, j int) bool {
		if all[i].area != all[j].area {
			return all[i].area > all[j].area
		}
		return items[all[i].idx].key < items[all[j].idx].key
	})

	free := container
	i := 0
	for i < len(all) {
		shortSide := math.Min(free.W, free.H)
		row := []sqEntry{all[i]}
		rowArea := all[i].area
		j := i + 1
		for j < len(all) {
			withNext := append(append([]sqEntry(nil), row...), all[j])
			if rowAspect(withNext, rowArea+all[j].area, shortSide) <= rowAspect(row, rowArea, shortSide) {
				row = withNext
				rowArea += all[j].area
				j++
			} else {
				break
			}
		}
		layoutRow(out, row, rowArea, &free)
		i = j
	}
	return out
}

// layoutRow 把一行铺进 free 的短边，并就地收缩 free。
func layoutRow(out []Rect, row []sqEntry, rowArea float64, free *Rect) {
	if free.W >= free.H {
		// free 较宽：行铺成竖直一列，列宽 = rowArea / 高度。
		colW := rowArea / math.Max(free.H, 1)
		y := free.Y
		for _, it := range row {
			h := it.area / math.Max(colW, 1)
			out[it.idx] = Rect{X: free.X, Y: y, W: colW, H: h}
			y += h
		}
		free.X += colW
		free.W -= colW
	} else {
		rowH := rowArea / math.Max(free.W, 1)
		x := free.X
		for _, it := range row {
			w := it.area / math.Max(rowH, 1)
			out[it.idx] = Rect{X: x, Y: free.Y, W: w, H: rowH}
			x += w
		}
		free.Y += rowH
		free.H -= rowH
	}
}

// rowAspect 返回一行中最差的长宽比（越接近 1 越好），area 为缩放后空间。
func rowAspect(row []sqEntry, rowArea, shortSide float64) float64 {
	if rowArea <= 0 || shortSide <= 0 {
		return math.Inf(1)
	}
	thickness := rowArea / shortSide
	worst := 0.0
	for _, it := range row {
		if it.area <= 0 {
			continue
		}
		length := it.area / thickness
		ratio := math.Max(length/thickness, thickness/length)
		if ratio > worst {
			worst = ratio
		}
	}
	if worst == 0 {
		return math.Inf(1)
	}
	return worst
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}
