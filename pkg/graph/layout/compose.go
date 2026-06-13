package layout

import (
	"math"
	"sort"
)

// compose.go：ELK 布局的输入构造（buildLayoutGraph）+ 产物映射（mapGeometry）。
// 取代旧 cartogram.go 的装箱与节点摆位——文件坐标/容器/边路由全部来自 ELK，
// 本文件只负责把图结构喂给 ELK，并把 ELK 世界坐标灌回符号/包节点（z3 锚点预留）。

// fileGroup 是一个文件街区的节点聚合（文件节点 + 其符号节点）。
type fileGroup struct {
	fileID    string
	packageID string
	fileNode  *Node
	symbols   []Node
}

// commGroup 是一个社区的内容分组。
type commGroup struct {
	id        string
	files     []*fileGroup
	fileIndex map[string]*fileGroup
	pkgNodes  []Node
}

// groupCommunities 把节点按社区 → 文件 → 符号分组（确定性：文件按 id 排序）。
func groupCommunities(nodes map[string]Node, nodeCommunity map[string]string) (map[string]*commGroup, []string) {
	groups := map[string]*commGroup{}
	get := func(commID string) *commGroup {
		g := groups[commID]
		if g == nil {
			g = &commGroup{id: commID, fileIndex: map[string]*fileGroup{}}
			groups[commID] = g
		}
		return g
	}
	for _, n := range nodes {
		commID := nodeCommunity[n.ID]
		if commID == "" {
			commID = "c0000"
		}
		g := get(commID)
		if n.Kind == KindPackage || n.Kind == KindModule {
			g.pkgNodes = append(g.pkgNodes, n)
			continue
		}
		fileID := canonicalFile(n)
		fg := g.fileIndex[fileID]
		if fg == nil {
			fg = &fileGroup{fileID: fileID, packageID: canonicalPackage(n)}
			g.fileIndex[fileID] = fg
			g.files = append(g.files, fg)
		}
		if n.Kind == KindFile {
			nn := n
			fg.fileNode = &nn
		} else {
			fg.symbols = append(fg.symbols, n)
		}
	}
	ids := make([]string, 0, len(groups))
	for id, g := range groups {
		sort.Slice(g.files, func(i, j int) bool { return g.files[i].fileID < g.files[j].fileID })
		ids = append(ids, id)
	}
	sort.Strings(ids)
	return groups, ids
}

// edgeAgg 是一对端点的聚合（按语义类计数 + 总权重）。
type edgeAgg struct {
	byClass map[string]int
	total   int
}

func (a *edgeAgg) add(class string, w int) {
	if a.byClass == nil {
		a.byClass = map[string]int{}
	}
	a.byClass[class] += w
	a.total += w
}

// buildLayoutGraph 构造喂给 ELK 的图结构（设计 R-D4）：
//   - 每社区 = 一个 compound 容器，文件 = 统一尺寸子节点；
//   - 社区内文件级聚合边（有向，保留方向供箭头）；
//   - 社区间聚合边（端点 = community id），每对一条（主导类 + 总流量）。
func buildLayoutGraph(nodes map[string]Node, edges []Edge, nodeCommunity map[string]string, communities []Community, opts Options) LayoutGraph {
	groups, commIDs := groupCommunities(nodes, nodeCommunity)

	// 文件级（社区内）+ 社区级（社区间）边聚合。
	intra := map[string]map[[2]string]*edgeAgg{} // comm -> (srcFile,dstFile) -> agg
	inter := map[[2]string]*edgeAgg{}             // (commA,commB) 字典序 -> agg
	for _, e := range edges {
		sn, ok := nodes[e.SourceID]
		if !ok {
			continue
		}
		dn, ok := nodes[e.TargetID]
		if !ok {
			continue
		}
		sc, dc := nodeCommunity[e.SourceID], nodeCommunity[e.TargetID]
		if sc == "" {
			sc = "c0000"
		}
		if dc == "" {
			dc = "c0000"
		}
		class := SemanticClass(e.Kind)
		w := int(math.Max(1, e.Weight))
		if sc == dc {
			sf, df := canonicalFile(sn), canonicalFile(dn)
			if sf == "" || df == "" || sf == df {
				continue
			}
			if intra[sc] == nil {
				intra[sc] = map[[2]string]*edgeAgg{}
			}
			key := [2]string{sf, df}
			if intra[sc][key] == nil {
				intra[sc][key] = &edgeAgg{}
			}
			intra[sc][key].add(class, w)
		} else {
			a, b := sc, dc
			if b < a {
				a, b = b, a
			}
			key := [2]string{a, b}
			if inter[key] == nil {
				inter[key] = &edgeAgg{}
			}
			inter[key].add(class, w)
		}
	}

	commByID := map[string]Community{}
	for _, c := range communities {
		commByID[c.ID] = c
	}

	out := LayoutGraph{
		Params: LayoutParams{
			NodeSpacing:      opts.NodeSpacing,
			LayerSpacing:     opts.LayerSpacing,
			CommunityPadding: opts.CommunityPadding,
			CommunityGap:     opts.CommunityGap,
			CornerRadius:     opts.CornerRadius,
		},
	}

	for _, commID := range commIDs {
		g := groups[commID]
		ci := LayoutCommunityInput{ID: commID, NodeCount: commByID[commID].NodeCount}
		for _, fg := range g.files {
			ci.Files = append(ci.Files, LayoutNodeInput{ID: fg.fileID, Width: opts.FileWidth, Height: opts.FileHeight})
		}
		// 社区内边（确定性排序）。
		intraEdges := intra[commID]
		keys := make([][2]string, 0, len(intraEdges))
		for k := range intraEdges {
			keys = append(keys, k)
		}
		sort.Slice(keys, func(i, j int) bool {
			if keys[i][0] != keys[j][0] {
				return keys[i][0] < keys[j][0]
			}
			return keys[i][1] < keys[j][1]
		})
		for _, k := range keys {
			agg := intraEdges[k]
			ci.IntraEdges = append(ci.IntraEdges, LayoutEdgeInput{
				SourceID: k[0], TargetID: k[1], SemanticClass: dominantClass(agg.byClass), Weight: agg.total,
			})
		}
		out.Communities = append(out.Communities, ci)
	}

	// 社区间边（确定性排序）。
	interKeys := make([][2]string, 0, len(inter))
	for k := range inter {
		interKeys = append(interKeys, k)
	}
	sort.Slice(interKeys, func(i, j int) bool {
		if interKeys[i][0] != interKeys[j][0] {
			return interKeys[i][0] < interKeys[j][0]
		}
		return interKeys[i][1] < interKeys[j][1]
	})
	for _, k := range interKeys {
		agg := inter[k]
		out.InterEdges = append(out.InterEdges, LayoutEdgeInput{
			SourceID: k[0], TargetID: k[1], SemanticClass: dominantClass(agg.byClass), Weight: agg.total,
		})
	}
	return out
}

// mappedResult 是 mapGeometry 的产物。
type mappedResult struct {
	Nodes       map[string]PositionedNode
	Communities []Community
	Blocks      []FileBlock
	EdgeRoutes  []EdgeRoute
}

// mapGeometry 把 ELK 世界坐标几何映射回 Result：文件卡片 → FileBlock + 文件节点；
// 符号节点排进文件卡片内部网格（z3 锚点预留）；包/模块节点排在社区容器顶部边带；
// 社区容器 → Community.Bounds；ELK 边路由 → EdgeRoute。
func mapGeometry(nodes map[string]Node, nodeCommunity map[string]string, communities []Community, geom *LayoutGeometry, opts Options) mappedResult {
	groups, _ := groupCommunities(nodes, nodeCommunity)
	commStat := map[string]Community{}
	for _, c := range communities {
		commStat[c.ID] = c
	}
	containerByID := map[string]Rect{}
	for _, c := range geom.Containers {
		containerByID[c.ID] = c.Rect
	}
	fileRectByID := map[string]Rect{}
	fileCommByID := map[string]string{}
	for _, n := range geom.Nodes {
		fileRectByID[n.ID] = n.Rect
		fileCommByID[n.ID] = n.CommunityID
	}

	out := mappedResult{Nodes: make(map[string]PositionedNode, len(nodes))}

	// 文件卡片 → FileBlock + 文件/符号节点。
	blocks := make([]FileBlock, 0, len(geom.Nodes))
	for _, g := range groups {
		for _, fg := range g.files {
			rect, ok := fileRectByID[fg.fileID]
			if !ok {
				continue
			}
			symCount := len(fg.symbols)
			b := FileBlock{
				FileID:          fg.fileID,
				CommunityID:     g.id,
				PackageID:       fg.packageID,
				Rect:            rect,
				SymbolCount:     symCount,
				AreaTier:        quantizeAreaTier(symCount),
				InteriorAnchorX: rect.CenterX(),
				InteriorAnchorY: rect.CenterY(),
			}
			blocks = append(blocks, b)
			placeBlockNodes(out.Nodes, b, fg, opts)
		}
		// 包/模块节点排在社区容器顶部边带（level community）。
		container := containerByID[g.id]
		pkgs := append([]Node(nil), g.pkgNodes...)
		sortNodes(pkgs)
		for j, n := range pkgs {
			out.Nodes[n.ID] = PositionedNode{
				ID:          n.ID,
				X:           container.X + float64(j%8)*opts.FileWidth,
				Y:           container.Y + float64(j/8)*opts.SymbolHeight,
				CommunityID: g.id,
				PackageID:   canonicalPackage(n),
				Level:       LevelCommunity,
			}
		}
	}
	sort.Slice(blocks, func(i, j int) bool {
		if blocks[i].CommunityID != blocks[j].CommunityID {
			return blocks[i].CommunityID < blocks[j].CommunityID
		}
		return blocks[i].FileID < blocks[j].FileID
	})
	out.Blocks = blocks

	// 社区容器 → Community（携带 stat 的 NodeCount/weights/PackageIDs + ELK bounds）。
	comms := make([]Community, 0, len(geom.Containers))
	for _, c := range geom.Containers {
		comm := commStat[c.ID]
		comm.ID = c.ID
		comm.Bounds = c.Rect
		comm.AnchorX = c.Rect.CenterX()
		comm.AnchorY = c.Rect.CenterY()
		comms = append(comms, comm)
	}
	sort.Slice(comms, func(i, j int) bool { return comms[i].ID < comms[j].ID })
	out.Communities = comms

	// ELK 边路由（带上固定圆角档）。
	routes := make([]EdgeRoute, 0, len(geom.Edges))
	for _, e := range geom.Edges {
		e.CornerRadius = opts.CornerRadius
		routes = append(routes, e)
	}
	sort.Slice(routes, func(i, j int) bool { return edgeRouteKey(routes[i]) < edgeRouteKey(routes[j]) })
	out.EdgeRoutes = routes

	return out
}

// placeBlockNodes 在一个文件卡片矩形内放置文件节点（顶部）+ 符号网格（z3 预留锚点）。
func placeBlockNodes(out map[string]PositionedNode, b FileBlock, g *fileGroup, opts Options) {
	if g == nil {
		return
	}
	if g.fileNode != nil {
		out[g.fileNode.ID] = PositionedNode{
			ID:          g.fileNode.ID,
			X:           b.Rect.CenterX(),
			Y:           b.Rect.Y + math.Min(28, b.Rect.H/3),
			CommunityID: b.CommunityID,
			FileID:      b.FileID,
			PackageID:   b.PackageID,
			Level:       LevelFile,
		}
	}
	symbols := append([]Node(nil), g.symbols...)
	sortNodes(symbols)
	cols := int(math.Max(1, math.Floor((b.Rect.W-24)/opts.SymbolWidth)))
	for i, n := range symbols {
		col := i % cols
		row := i / cols
		out[n.ID] = PositionedNode{
			ID:          n.ID,
			X:           b.Rect.X + 12 + float64(col)*opts.SymbolWidth,
			Y:           b.Rect.Y + 40 + float64(row)*opts.SymbolHeight,
			CommunityID: b.CommunityID,
			FileID:      b.FileID,
			PackageID:   b.PackageID,
			Level:       LevelSymbol,
		}
	}
}

// quantizeAreaTier 把符号数映射到 1..5 档（标签重要度 / 角标用；不再驱动面积，R-D3）。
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

// dominantClass 返回计数最高的语义类（平局取字典序最小）。
func dominantClass(byClass map[string]int) string {
	best, bestN := "", -1
	for c, n := range byClass {
		if n > bestN || (n == bestN && (best == "" || c < best)) {
			best, bestN = c, n
		}
	}
	return best
}
