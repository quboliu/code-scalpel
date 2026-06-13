package layout

import (
	"math"
	"sort"
)

// compose.go：力导向地图布局的输入构造（buildFileGraph / buildForceGraph）+ 产物映射
// （mapForceLayout）。ADR 0023 修订三 / M1。取代旧 ELK compound 容器构造与几何回灌。
//
// 数据流：节点聚合到文件级（楼 = 文件，符号挂到所属文件）→ 文件图（无向边喂 Louvain +
// 力导向、有向聚合喂边路由）→ 力导向产局部坐标 + 社区 bbox + 宏观中心 → Go 去重叠打包
// （pack.go）定社区世界区域 → 文件世界坐标 = 区域 origin + 局部坐标 → Result。

// fileGroup 是一个文件街区的节点聚合（文件节点 + 其符号节点）。
type fileGroup struct {
	fileID    string
	packageID string
	fileNode  *Node
	symbols   []Node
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

// fileGraph 是聚合到文件级的代码图：文件节点 + 无向聚合边（聚类/力导向用）+ 有向聚合边
// （边路由用）。楼 = File 节点；符号经归属上卷到所属文件，本身不成楼、不进力导向。
type fileGraph struct {
	fileIDs         []string              // 排序确定
	groups          map[string]*fileGroup // fileID -> 文件街区
	packageNodes    []Node                // 包/模块节点（区标签 / 顶层定位用，不进力导向）
	undirectedEdges []WeightedEdge        // 文件-文件无向聚合（喂 Louvain + 力导向）
	directed        []directedFileEdge    // 文件-文件有向聚合（喂边路由，排序确定）
	// symbolFile：符号节点 ID -> 其所属文件街区键（= File 节点的 canonicalFile）。
	// 归属不到任何 File 节点的符号缺席（被丢弃：不成楼、不定位、边不上卷）。File / 包节点不在此表。
	symbolFile map[string]string
}

type directedFileEdge struct {
	source string
	target string
	class  string
	weight int
}

// buildFileGraph 把代码图收敛到文件级（ADR 0023 修订三 / M1 修复）：
//   - 楼 = File 节点（建文件街区，键 = canonicalFile(fileNode)）；
//   - 包/模块节点单列（区标签 / 顶层定位用，不进力导向）；
//   - 符号节点经「主路 file 键匹配 → 回退结构边包含链」归属到所属文件街区，归属不到则丢弃
//     （根因修复：旧版把 file 为空的符号按 "nofile:"+ID 各自成楼，喂爆 Louvain/forcemap）；
//   - 边按文件端点上卷聚合（跳过包端点、未归属符号、自环）。
func buildFileGraph(nodes map[string]Node, edges []Edge) fileGraph {
	groups := map[string]*fileGroup{}
	var packageNodes []Node
	var symbolNodes []Node
	// fileKeyByNodeID：File 节点 ID -> 其街区键，供包含链上溯与按 id 引用文件的边解析。
	fileKeyByNodeID := map[string]string{}

	// Pass 1：分区。楼只来自 File 节点；包是区标签候选；其余皆符号（z3 房间），暂存待归属。
	for _, n := range nodes {
		switch {
		case n.Kind == KindPackage || n.Kind == KindModule:
			packageNodes = append(packageNodes, n)
		case n.Kind == KindFile:
			key := canonicalFile(n)
			g := groups[key]
			if g == nil {
				g = &fileGroup{fileID: key, packageID: canonicalPackage(n)}
				groups[key] = g
			}
			nn := n
			g.fileNode = &nn
			g.packageID = canonicalPackage(n) // 文件节点的包归属更权威
			fileKeyByNodeID[n.ID] = key
		default:
			symbolNodes = append(symbolNodes, n)
		}
	}

	// 结构边父表（child -> parent），取 SemanticClass=="structure"（CONTAINS/DECLARES/DEFINES）。
	parentOf := buildContainmentParents(nodes, edges)

	// Pass 2：符号归属到 File 街区。主路 file 键匹配；回退沿包含链上溯到 File 节点；都不中则丢弃。
	symbolFile := make(map[string]string, len(symbolNodes))
	sortNodes(symbolNodes) // 确定性归属顺序
	for _, s := range symbolNodes {
		key := attributeSymbolFile(s, groups, fileKeyByNodeID, parentOf, nodes)
		if key == "" {
			continue
		}
		symbolFile[s.ID] = key
		groups[key].symbols = append(groups[key].symbols, s)
	}

	fileIDs := make([]string, 0, len(groups))
	for id, g := range groups {
		sortNodes(g.symbols)
		fileIDs = append(fileIDs, id)
	}
	sort.Strings(fileIDs)

	// fileKeyOf 把任意边端点节点映射到其文件街区键（"" = 跳过：包 / 未归属符号 / 无街区文件）。
	fileKeyOf := func(n Node) string {
		switch {
		case n.Kind == KindPackage || n.Kind == KindModule:
			return ""
		case n.Kind == KindFile:
			if k, ok := fileKeyByNodeID[n.ID]; ok {
				return k
			}
			return ""
		default:
			return symbolFile[n.ID]
		}
	}

	// 有向文件级聚合（边路由）：符号边按归属上卷到所属文件之间。
	directedAgg := map[[2]string]*edgeAgg{}
	for _, e := range edges {
		sn, ok := nodes[e.SourceID]
		if !ok {
			continue
		}
		dn, ok := nodes[e.TargetID]
		if !ok {
			continue
		}
		sf, df := fileKeyOf(sn), fileKeyOf(dn)
		if sf == "" || df == "" || sf == df {
			continue
		}
		key := [2]string{sf, df}
		agg := directedAgg[key]
		if agg == nil {
			agg = &edgeAgg{}
			directedAgg[key] = agg
		}
		agg.add(SemanticClass(e.Kind), int(math.Max(1, e.Weight)))
	}
	directed := make([]directedFileEdge, 0, len(directedAgg))
	for k, agg := range directedAgg {
		directed = append(directed, directedFileEdge{
			source: k[0], target: k[1], class: dominantClass(agg.byClass), weight: agg.total,
		})
	}
	sort.Slice(directed, func(i, j int) bool {
		if directed[i].source != directed[j].source {
			return directed[i].source < directed[j].source
		}
		if directed[i].target != directed[j].target {
			return directed[i].target < directed[j].target
		}
		return directed[i].class < directed[j].class
	})

	// 无向文件级聚合（聚类 + 力导向）：两向求和。
	undirectedAgg := map[[2]string]float64{}
	for _, e := range directed {
		a, b := e.source, e.target
		if b < a {
			a, b = b, a
		}
		undirectedAgg[[2]string{a, b}] += float64(e.weight)
	}
	undirected := make([]WeightedEdge, 0, len(undirectedAgg))
	for k, w := range undirectedAgg {
		undirected = append(undirected, WeightedEdge{Source: k[0], Target: k[1], Weight: w})
	}
	sort.Slice(undirected, func(i, j int) bool {
		if undirected[i].Source != undirected[j].Source {
			return undirected[i].Source < undirected[j].Source
		}
		return undirected[i].Target < undirected[j].Target
	})

	return fileGraph{
		fileIDs:         fileIDs,
		groups:          groups,
		packageNodes:    packageNodes,
		undirectedEdges: undirected,
		directed:        directed,
		symbolFile:      symbolFile,
	}
}

// buildContainmentParents 从结构边（CONTAINS/DECLARES/DEFINES，SemanticClass=="structure"）
// 构造 child -> parent 父表（source=父、target=子）。冲突取字典序最小父，确定性。供符号→文件
// 归属在 file 键缺失/不一致时沿包含链上溯（File→Class→Method 等多级）。
func buildContainmentParents(nodes map[string]Node, edges []Edge) map[string]string {
	parentOf := map[string]string{}
	for _, e := range edges {
		if SemanticClass(e.Kind) != "structure" {
			continue
		}
		child, parent := e.TargetID, e.SourceID
		if child == "" || parent == "" || child == parent {
			continue
		}
		if _, ok := nodes[child]; !ok {
			continue
		}
		if _, ok := nodes[parent]; !ok {
			continue
		}
		if cur, ok := parentOf[child]; !ok || parent < cur {
			parentOf[child] = parent
		}
	}
	return parentOf
}

// attributeSymbolFile 把一个符号归属到 File 街区键：
//   - 主路：符号自身 file 键命中某 File 街区；
//   - 回退：沿包含链上溯（带深度上限 + 防环）遇到 File 节点 → 归属到其街区键；
//   - 都不中 → "" （丢弃）。
func attributeSymbolFile(s Node, groups map[string]*fileGroup, fileKeyByNodeID, parentOf map[string]string, nodes map[string]Node) string {
	if k := canonicalFile(s); k != "" {
		if _, ok := groups[k]; ok {
			return k
		}
	}
	cur := s.ID
	visited := map[string]bool{cur: true}
	for depth := 0; depth < 64; depth++ {
		parent, ok := parentOf[cur]
		if !ok || visited[parent] {
			break
		}
		visited[parent] = true
		if pn, ok := nodes[parent]; ok && pn.Kind == KindFile {
			if k, ok := fileKeyByNodeID[parent]; ok {
				return k
			}
			return ""
		}
		cur = parent
	}
	return ""
}

// buildNodeCommunity 把 File 节点 + 符号（经 fg.symbolFile）+ 包（经主导社区）映射到社区。
// 供社区内外权重与社区间边聚合按文件级归属计算（符号不定位，但其边按所属文件的社区投影）。
func buildNodeCommunity(fg fileGraph, fileCommunity map[string]string) map[string]string {
	out := make(map[string]string)
	for fileID, g := range fg.groups {
		comm := fileCommunity[fileID]
		if comm == "" {
			comm = "c0000"
		}
		if g.fileNode != nil {
			out[g.fileNode.ID] = comm
		}
		for _, s := range g.symbols {
			out[s.ID] = comm
		}
	}
	pkgToComm := dominantCommunityByPackage(fg, fileCommunity)
	for _, n := range fg.packageNodes {
		if c := pkgToComm[canonicalPackage(n)]; c != "" {
			out[n.ID] = c
		}
	}
	return out
}

// buildForceGraph 把文件图 + 社区归属构造成力导向引擎输入（确定性排序）。
func buildForceGraph(fg fileGraph, fileCommunity map[string]string, opts Options) ForceGraph {
	out := ForceGraph{
		Params: ForceParams{
			Seed:         opts.ForceSeed,
			Iterations:   opts.ForceIterations,
			CardW:        opts.FileWidth,
			CardH:        opts.FileHeight,
			Padding:      opts.CommunityPadding,
			CommunityGap: opts.CommunityGap,
		},
	}
	for _, id := range fg.fileIDs {
		comm := fileCommunity[id]
		if comm == "" {
			comm = "c0000"
		}
		out.Nodes = append(out.Nodes, ForceNode{ID: id, CommunityID: comm})
	}
	for _, e := range fg.undirectedEdges {
		out.Edges = append(out.Edges, ForceEdge{SourceID: e.Source, TargetID: e.Target, Weight: e.Weight})
	}
	return out
}

// mappedResult 是 mapForceLayout 的产物。
type mappedResult struct {
	Nodes       map[string]PositionedNode
	Communities []Community
	Blocks      []FileBlock
	EdgeRoutes  []EdgeRoute
}

// mapForceLayout 把力导向局部坐标 + 去重叠打包后的社区区域映射回 Result：文件世界坐标 =
// 区域 origin + 局部坐标；文件卡片以文件点为中心；包节点定位在其主导社区中心；社区 →
// Community（Bounds + 主导包标签 + 统计）；边 → 直线 EdgeRoute。
// 符号是 z3 房间，本期不定位（Result.Nodes 只含 File + 包，无 LevelSymbol）。
func mapForceLayout(edges []Edge, fg fileGraph, fileCommunity, nodeCommunity map[string]string, geom *ForceLayout, regions map[string]Rect, opts Options) mappedResult {
	localByFile := make(map[string][2]float64, len(geom.Nodes))
	for _, n := range geom.Nodes {
		localByFile[n.ID] = [2]float64{n.X, n.Y}
	}

	out := mappedResult{Nodes: make(map[string]PositionedNode, len(fg.fileIDs)+len(fg.packageNodes))}
	fileGlobalPt := make(map[string][2]float64, len(fg.fileIDs))
	blocks := make([]FileBlock, 0, len(fg.fileIDs))

	for _, fileID := range fg.fileIDs {
		g := fg.groups[fileID]
		commID := fileCommunity[fileID]
		if commID == "" {
			commID = "c0000"
		}
		region := regions[commID]
		local := localByFile[fileID]
		px := region.X + local[0]
		py := region.Y + local[1]
		fileGlobalPt[fileID] = [2]float64{px, py}

		card := Rect{X: px - opts.FileWidth/2, Y: py - opts.FileHeight/2, W: opts.FileWidth, H: opts.FileHeight}
		symCount := len(g.symbols)
		blocks = append(blocks, FileBlock{
			FileID:          fileID,
			CommunityID:     commID,
			PackageID:       g.packageID,
			Rect:            card,
			SymbolCount:     symCount,
			AreaTier:        quantizeAreaTier(symCount),
			InteriorAnchorX: px,
			InteriorAnchorY: py,
		})

		if g.fileNode != nil {
			out.Nodes[g.fileNode.ID] = PositionedNode{
				ID:          g.fileNode.ID,
				X:           px,
				Y:           py,
				CommunityID: commID,
				FileID:      fileID,
				PackageID:   g.packageID,
				Level:       LevelFile,
			}
		}
		// 符号（z3 房间）本期不定位：不写 PositionedNode（无 level3）。其边已在
		// buildFileGraph 上卷到文件级，社区归属由 nodeCommunity 承载。
	}
	sort.Slice(blocks, func(i, j int) bool {
		if blocks[i].CommunityID != blocks[j].CommunityID {
			return blocks[i].CommunityID < blocks[j].CommunityID
		}
		return blocks[i].FileID < blocks[j].FileID
	})
	out.Blocks = blocks

	// 包节点定位在其主导社区中心（LevelCommunity）。
	pkgToComm := dominantCommunityByPackage(fg, fileCommunity)
	pkgNodes := append([]Node(nil), fg.packageNodes...)
	sortNodes(pkgNodes)
	for _, n := range pkgNodes {
		commID := pkgToComm[canonicalPackage(n)]
		if commID == "" {
			continue
		}
		region := regions[commID]
		out.Nodes[n.ID] = PositionedNode{
			ID:          n.ID,
			X:           region.CenterX(),
			Y:           region.CenterY(),
			CommunityID: commID,
			PackageID:   canonicalPackage(n),
			Level:       LevelCommunity,
		}
	}

	out.Communities = buildCommunityStats(edges, fg, fileCommunity, nodeCommunity, regions)
	out.EdgeRoutes = buildEdgeRoutes(fg, fileCommunity, fileGlobalPt, opts)
	return out
}

// dominantCommunityByPackage：每个包归到含其文件最多的社区（平局取字典序最小社区）。
func dominantCommunityByPackage(fg fileGraph, fileCommunity map[string]string) map[string]string {
	counts := map[string]map[string]int{} // pkg -> comm -> n
	for _, id := range fg.fileIDs {
		g := fg.groups[id]
		comm := fileCommunity[id]
		if comm == "" {
			comm = "c0000"
		}
		if counts[g.packageID] == nil {
			counts[g.packageID] = map[string]int{}
		}
		counts[g.packageID][comm]++
	}
	out := map[string]string{}
	for pkg, byComm := range counts {
		best, bestN := "", -1
		for comm, n := range byComm {
			if n > bestN || (n == bestN && (best == "" || comm < best)) {
				best, bestN = comm, n
			}
		}
		out[pkg] = best
	}
	return out
}

// buildCommunityStats 算每个社区的区域 + 主导包标签 + 节点数 + 内外权重。内外权重按
// nodeCommunity（File+符号+包→社区）把每条原始边端点投影到社区计算（符号边按所属文件上卷）。
func buildCommunityStats(edges []Edge, fg fileGraph, fileCommunity, nodeCommunity map[string]string, regions map[string]Rect) []Community {
	type acc struct {
		nodeCount      int
		pkgCount       map[string]int
		internalWeight float64
		externalWeight float64
	}
	byComm := map[string]*acc{}
	get := func(id string) *acc {
		a := byComm[id]
		if a == nil {
			a = &acc{pkgCount: map[string]int{}}
			byComm[id] = a
		}
		return a
	}
	// 文件 + 符号计数、包计数。
	for _, id := range fg.fileIDs {
		g := fg.groups[id]
		comm := fileCommunity[id]
		if comm == "" {
			comm = "c0000"
		}
		a := get(comm)
		a.pkgCount[g.packageID]++
		a.nodeCount += len(g.symbols)
		if g.fileNode != nil {
			a.nodeCount++
		}
	}
	// 包节点计数（归到主导社区）。
	pkgToComm := dominantCommunityByPackage(fg, fileCommunity)
	for _, n := range fg.packageNodes {
		comm := pkgToComm[canonicalPackage(n)]
		if comm == "" {
			continue
		}
		get(comm).nodeCount++
	}
	// 内外权重（按 nodeCommunity 把端点投影到社区；符号边按所属文件的社区计入）。
	for _, e := range edges {
		sc := nodeCommunity[e.SourceID]
		dc := nodeCommunity[e.TargetID]
		if sc == "" || dc == "" {
			continue
		}
		if sc == dc {
			get(sc).internalWeight += e.Weight
		} else {
			get(sc).externalWeight += e.Weight
			get(dc).externalWeight += e.Weight
		}
	}

	out := make([]Community, 0, len(byComm))
	for id, a := range byComm {
		region := regions[id]
		out = append(out, Community{
			ID:             id,
			AnchorX:        region.CenterX(),
			AnchorY:        region.CenterY(),
			PackageIDs:     dominantFirstPackages(a.pkgCount),
			NodeCount:      a.nodeCount,
			InternalWeight: a.internalWeight,
			ExternalWeight: a.externalWeight,
			Bounds:         region,
		})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out
}

// dominantFirstPackages 返回社区内包列表，[0] = 占比最高（区标签源，平局取字典序最小），
// 其余按字典序。
func dominantFirstPackages(pkgCount map[string]int) []string {
	type pc struct {
		pkg string
		n   int
	}
	all := make([]pc, 0, len(pkgCount))
	for pkg, n := range pkgCount {
		all = append(all, pc{pkg, n})
	}
	if len(all) == 0 {
		return nil
	}
	// 主导包。
	sort.Slice(all, func(i, j int) bool {
		if all[i].n != all[j].n {
			return all[i].n > all[j].n
		}
		return all[i].pkg < all[j].pkg
	})
	dominant := all[0].pkg
	rest := make([]string, 0, len(all)-1)
	for _, p := range all {
		if p.pkg != dominant {
			rest = append(rest, p.pkg)
		}
	}
	sort.Strings(rest)
	return append([]string{dominant}, rest...)
}

// buildEdgeRoutes 把有向文件级聚合边映射成直线 EdgeRoute（M1 简版）：端点 = 两端文件世界点，
// CrossCommunity = 端点社区不同，箭头取末段方向。道路精修（正交/曲线/高速/聚合）留 M3。
func buildEdgeRoutes(fg fileGraph, fileCommunity map[string]string, fileGlobalPt map[string][2]float64, opts Options) []EdgeRoute {
	routes := make([]EdgeRoute, 0, len(fg.directed))
	for _, e := range fg.directed {
		s, ok1 := fileGlobalPt[e.source]
		d, ok2 := fileGlobalPt[e.target]
		if !ok1 || !ok2 {
			continue
		}
		sc, dc := fileCommunity[e.source], fileCommunity[e.target]
		if sc == "" {
			sc = "c0000"
		}
		if dc == "" {
			dc = "c0000"
		}
		cross := sc != dc
		ca, cb := "", ""
		if cross {
			ca, cb = sc, dc
			if cb < ca {
				ca, cb = cb, ca
			}
		}
		routes = append(routes, EdgeRoute{
			SourceID:       e.source,
			TargetID:       e.target,
			SemanticClass:  e.class,
			CrossCommunity: cross,
			Points:         [][2]float64{s, d},
			SourcePort:     s,
			TargetPort:     d,
			Arrow:          arrowDir(s, d),
			Weight:         e.weight,
			CommunityA:     ca,
			CommunityB:     cb,
			CornerRadius:   opts.CornerRadius,
		})
	}
	sort.Slice(routes, func(i, j int) bool { return edgeRouteKey(routes[i]) < edgeRouteKey(routes[j]) })
	return routes
}

// arrowDir 返回末段主方向：0 none, 1 +x, 2 -x, 3 +y, 4 -y。
func arrowDir(s, d [2]float64) int {
	dx, dy := d[0]-s[0], d[1]-s[1]
	if dx == 0 && dy == 0 {
		return 0
	}
	switch {
	case math.Abs(dx) >= math.Abs(dy) && dx > 0:
		return 1
	case math.Abs(dx) >= math.Abs(dy) && dx < 0:
		return 2
	case dy > 0:
		return 3
	default:
		return 4
	}
}

// quantizeAreaTier 把符号数映射到 1..5 档（标签重要度 / 角标用；不驱动面积）。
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
