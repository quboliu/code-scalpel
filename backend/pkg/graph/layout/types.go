// Package layout provides deterministic, backend-side map layout for code graphs.
//
// ADR 0023 修订三（最终架构）M1 切片：布局地基 = 力导向 + 社区聚类。
//   - 社区聚类：仓内确定性 Louvain（louvain.go）跑在文件图上 → 区 = 文件簇。
//   - 力导向：Node ngraph.forcelayout 子进程（pkg/graph/layout/forcemap）——微观对每个
//     社区子图算文件局部坐标，宏观对社区图算社区中心。
//   - 宏观去重叠打包（pack.go）+ 映射（compose.go）在 Go 侧确定性完成。
//
// 节点粒度：楼 = 文件（NODE_TYPE_FILE）。符号边聚合到文件级；符号节点定位在其文件点
// （z3 锚点预留，本期不渲染）。边路由 M1 简版 = 两端文件直线，道路精修留 M3。
package layout

import (
	"context"
	"fmt"
	"path"
	"sort"
	"strings"
)

type NodeKind string

const (
	KindPackage   NodeKind = "Package"
	KindFile      NodeKind = "File"
	KindClass     NodeKind = "Class"
	KindStruct    NodeKind = "Struct"
	KindInterface NodeKind = "Interface"
	KindFunction  NodeKind = "Function"
	KindMethod    NodeKind = "Method"
	KindVariable  NodeKind = "Variable"
	KindConstant  NodeKind = "Constant"
	KindEnum      NodeKind = "Enum"
	KindTypeAlias NodeKind = "TypeAlias"
	KindField     NodeKind = "Field"
	KindModule    NodeKind = "Module"
	KindNamedType NodeKind = "NamedType"
)

type Node struct {
	ID            string
	Kind          NodeKind
	Name          string
	QualifiedName string
	PackageID     string
	FileID        string
	FilePath      string
	// Deleted 标记墓碑节点（:Deleted）。布局输入排除（readGraph 跳过）——与 Neo4j
	// reader 的 `WHERE NOT n:Deleted` 构成纵深防御，并让 layout 层 fixture 可自洽断言
	// Deleted 不进布局。生产 reader 预过滤，故此字段在生产恒为 false。
	Deleted bool
}

type Edge struct {
	SourceID string
	TargetID string
	Kind     string
	Weight   float64
}

type Provider interface {
	ForEachNode(ctx context.Context, yield func(Node) error) error
	ForEachEdge(ctx context.Context, yield func(Edge) error) error
}

type Graph struct {
	Nodes []Node
	Edges []Edge
}

func (g Graph) ForEachNode(ctx context.Context, yield func(Node) error) error {
	for _, n := range g.Nodes {
		if err := ctx.Err(); err != nil {
			return err
		}
		if err := yield(n); err != nil {
			return err
		}
	}
	return nil
}

func (g Graph) ForEachEdge(ctx context.Context, yield func(Edge) error) error {
	for _, e := range g.Edges {
		if err := ctx.Err(); err != nil {
			return err
		}
		if err := yield(e); err != nil {
			return err
		}
	}
	return nil
}

// Options 控制力导向地图布局（ADR 0023 修订三 / M1）。旧 ELK/cartogram 专属参数
// （NodeSpacing/LayerSpacing/SymbolWidth/SymbolHeight）已随退役删除。
type Options struct {
	// FileWidth/FileHeight：文件卡片统一尺寸（楼 = 文件，统一卡片美学）。
	FileWidth  float64
	FileHeight float64
	// CommunityPadding：社区区域内边距（文件不贴边）。
	CommunityPadding float64
	// CommunityGap：社区区域间最小留白（街道 / 高速走廊）。
	CommunityGap float64
	// CornerRadius：边折线固定圆角档（透传前端 / M3 道路用）。
	CornerRadius float64
	// ForceSeed：力导向确定性种子（固定 → 同输入同输出）。
	ForceSeed int64
	// ForceIterations：力导向固定迭代数（固定 → 确定性收敛）。
	ForceIterations int
	// StructuralPackageThreshold：包结构变化触发局部重排的阈值（D9）。
	StructuralPackageThreshold int
	// RedrawOverlapThreshold：社区映射重合度低于此值触发全图重绘（D9，默认 0.7）。
	RedrawOverlapThreshold float64
}

func (o Options) withDefaults() Options {
	if o.FileWidth <= 0 {
		o.FileWidth = 220
	}
	if o.FileHeight <= 0 {
		o.FileHeight = 96
	}
	if o.CommunityPadding <= 0 {
		o.CommunityPadding = 64
	}
	if o.CommunityGap <= 0 {
		o.CommunityGap = 240
	}
	if o.CornerRadius <= 0 {
		o.CornerRadius = 12
	}
	if o.ForceSeed == 0 {
		o.ForceSeed = 1
	}
	if o.ForceIterations <= 0 {
		o.ForceIterations = 400
	}
	if o.StructuralPackageThreshold <= 0 {
		o.StructuralPackageThreshold = 8
	}
	if o.RedrawOverlapThreshold <= 0 {
		o.RedrawOverlapThreshold = 0.7
	}
	return o
}

// Layouter 是力导向布局引擎抽象（ADR 0023 修订三 / M1）。实现走 Node ngraph.forcelayout
// 子进程（pkg/graph/layout/forcemap）：输入文件图（节点带社区归属）→ 输出每文件社区局部
// 坐标 + 每社区局部 bbox + 社区宏观中心（世界单位）。宏观去重叠打包在 Go 侧（pack.go）。
// layout 包对实现无依赖（proto-free / JSON），便于以纯 Go fake 做编排单测。
type Layouter interface {
	Layout(ctx context.Context, graph ForceGraph) (*ForceLayout, error)
}

// ForceGraph 是喂给力导向引擎的文件图：节点 = 文件（带社区归属），边 = 文件级聚合无向边。
type ForceGraph struct {
	Nodes  []ForceNode
	Edges  []ForceEdge
	Params ForceParams
}

type ForceNode struct {
	ID          string
	CommunityID string
}

type ForceEdge struct {
	SourceID string
	TargetID string
	Weight   float64
}

type ForceParams struct {
	Seed         int64
	Iterations   int
	CardW        float64 // 文件卡片宽（微观归一化用，使卡片落在 [0,W]）
	CardH        float64 // 文件卡片高
	Padding      float64 // 社区区域内边距
	CommunityGap float64 // 社区间留白（宏观铺开尺度）
}

// ForceLayout 是力导向引擎产物。Nodes 为社区局部坐标（min 已归零、卡片含于 [0,W]×[0,H]）；
// Communities 携带各社区局部 bbox（W,H，已含卡片 + padding）+ 宏观中心（打包前种子位置）。
type ForceLayout struct {
	Nodes       []ForcePositionedNode
	Communities []ForceCommunity
}

type ForcePositionedNode struct {
	ID          string
	CommunityID string
	X           float64
	Y           float64
}

type ForceCommunity struct {
	ID      string
	W       float64
	H       float64
	CenterX float64
	CenterY float64
}

// LayoutLevel 标记节点在地图 LOD 体系中的归属层（D1）。
// z3（符号内部）首期不算独立坐标不渲染（定位在文件点），但 schema 预留。
type LayoutLevel int

const (
	LevelCommunity LayoutLevel = 0 // z0/z1：城市轮廓 / 城区（包/簇）
	LevelFile      LayoutLevel = 2 // z2：街区（文件）
	LevelSymbol    LayoutLevel = 3 // z3：建筑内部（符号），首期预留
)

// Rect 是世界坐标系下的轴对齐矩形（左上角 X/Y + 宽高）。
type Rect struct {
	X float64
	Y float64
	W float64
	H float64
}

func (r Rect) Right() float64   { return r.X + r.W }
func (r Rect) Bottom() float64  { return r.Y + r.H }
func (r Rect) CenterX() float64 { return r.X + r.W/2 }
func (r Rect) CenterY() float64 { return r.Y + r.H/2 }

// overlaps 判定两矩形是否有正面积相交（边贴边不算重叠）。
func (r Rect) overlaps(o Rect) bool {
	return r.X < o.Right() && o.X < r.Right() && r.Y < o.Bottom() && o.Y < r.Bottom()
}

type PositionedNode struct {
	ID          string
	X           float64
	Y           float64
	CommunityID string
	FileID      string
	PackageID   string
	// Level：节点所属 LOD 层（D1）。符号节点为 LevelSymbol（定位在文件点，首期预留）。
	Level LayoutLevel
}

type Community struct {
	ID             string
	AnchorX        float64
	AnchorY        float64
	PackageIDs     []string // [0] = 主导包（区标签源），其余按字典序
	NodeCount      int
	InternalWeight float64
	ExternalWeight float64
	// Bounds：社区区域世界矩形（力导向 bbox 经去重叠打包后的最终位置）。AnchorX/Y = 中心。
	Bounds Rect
}

// FileBlock 是社区区域内的一个「街区」（一个文件）。M1 = 以文件世界点为中心的统一卡片
// （楼 = 文件）；卡片 treemap 打包 / 零重叠精修留 M3。
type FileBlock struct {
	FileID      string
	CommunityID string
	PackageID   string
	Rect        Rect
	SymbolCount int
	// AreaTier：面积量化档位 1..5（标签重要度 / 角标用，不驱动面积）。
	AreaTier int
	// InteriorAnchorX/Y：z3 文件内部展开锚点（首期预留，零迁移）。
	InteriorAnchorX float64
	InteriorAnchorY float64
}

type CommunityEdgeAggregate struct {
	CommunityA    string
	CommunityB    string
	SemanticClass string
	Weight        int
}

type Result struct {
	Nodes       map[string]PositionedNode
	Communities []Community
	Aggregates  []CommunityEdgeAggregate
	Stats       Stats
	// Blocks：文件卡片矩形，按 (community, file) 排序确定性。
	Blocks []FileBlock
	// EdgeRoutes：文件间边路由（M1 = 两端世界坐标直线）。社区内 + 社区间边，
	// 按 (source, target, class) 排序确定性。下游瓦片产线消费其 points/端点/语义类。
	EdgeRoutes []EdgeRoute
}

// Polyline 是折线 + 固定圆角档（透传前端）。
type Polyline struct {
	Points       [][2]float64
	CornerRadius float64
}

// EdgeRoute 是文件间边路由（ADR 0023 修订三 / M1）。Points 为世界坐标折线（M1 = [起点,终点]
// 直线，M3 升级正交/曲线道路）；SourcePort/TargetPort 为端点；Arrow 为目标端箭头朝向；
// CrossCommunity 区分社区内/间，跨社区时 CommunityA/B 按字典序填（供下游干道聚合）。
type EdgeRoute struct {
	SourceID       string
	TargetID       string
	SemanticClass  string
	CrossCommunity bool
	Points         [][2]float64
	SourcePort     [2]float64
	TargetPort     [2]float64
	// Arrow：目标端箭头朝向。0 none, 1 +x(→), 2 -x(←), 3 +y(↓), 4 -y(↑)。
	Arrow      int
	Weight     int
	CommunityA string // CrossCommunity 时填，A<B 字典序
	CommunityB string
	// CornerRadius：折线固定圆角档（透传前端，来自 Options.CornerRadius）。
	CornerRadius float64
}

type IncrementalChangeSet struct {
	AddedNodeIDs    []string
	ModifiedNodeIDs []string
	RemovedNodeIDs  []string
}

type IncrementalResult struct {
	*Result
	FullRecompute       bool
	AffectedCommunities []string
	// Decision：diff 驱动的重排判定（D9）。Tier==TierNone 表示零动作，
	// 调用方应跳过写盘、不顶高 layout_affecting_version。
	Decision RelayoutDecision
}

type Stats struct {
	NodeCount      int
	EdgeCount      int
	PackageCount   int
	FileCount      int
	CommunityCount int
	// EdgeRouteCount：物化的边路由条数（社区内 + 社区间，可观测）。
	EdgeRouteCount int
}

// Compute 跑一次全量地图布局（ADR 0023 修订三 / M1）：读图 → 聚合到文件级 → 文件图 Louvain
// 社区聚类 → 子进程力导向（微观文件局部坐标 + 宏观社区中心）→ Go 去重叠打包 → 映射进 Result
// （文件世界坐标 + 社区区域 + 直线边路由）。ctx 全程响应取消。layouter 为力导向引擎实现
// （pkg/graph/layout/forcemap）。
func Compute(ctx context.Context, provider Provider, layouter Layouter, opts Options) (*Result, error) {
	opts = opts.withDefaults()
	if layouter == nil {
		return nil, fmt.Errorf("layout: nil layouter")
	}
	nodes, edges, err := readGraph(ctx, provider)
	if err != nil {
		return nil, err
	}
	if len(nodes) == 0 {
		return &Result{Nodes: map[string]PositionedNode{}}, nil
	}

	fg := buildFileGraph(nodes, edges)
	if len(fg.fileIDs) == 0 {
		// 只有包/模块节点、无文件：无可摆放的楼，返回空几何（不起子进程）。
		return &Result{Nodes: map[string]PositionedNode{}, Stats: Stats{
			NodeCount:    len(nodes),
			EdgeCount:    len(edges),
			PackageCount: len(collectPackages(nodes)),
		}}, nil
	}

	detected := DetectCommunities(fg.fileIDs, fg.undirectedEdges, LouvainOptions{})
	fileCommunity := normalizeCommunities(detected)
	// nodeCommunity 把 File + 符号（经 fg.symbolFile 归属）+ 包（经主导社区）映射到社区，
	// 供社区内外权重与社区间边聚合按文件级归属计算（符号不定位，但其边仍按所属文件上卷）。
	nodeCommunity := buildNodeCommunity(fg, fileCommunity)

	forceGraph := buildForceGraph(fg, fileCommunity, opts)
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	geom, err := layouter.Layout(ctx, forceGraph)
	if err != nil {
		return nil, fmt.Errorf("forcemap layout: %w", err)
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}

	regions := packCommunities(geom.Communities, opts)
	mapped := mapForceLayout(edges, fg, fileCommunity, nodeCommunity, geom, regions, opts)
	aggregates := aggregateCommunityEdges(edges, nodeCommunity)

	return &Result{
		Nodes:       mapped.Nodes,
		Communities: mapped.Communities,
		Aggregates:  aggregates,
		Blocks:      mapped.Blocks,
		EdgeRoutes:  mapped.EdgeRoutes,
		Stats: Stats{
			NodeCount:      len(nodes),
			EdgeCount:      len(edges),
			PackageCount:   len(collectPackages(nodes)),
			FileCount:      countFiles(nodes),
			CommunityCount: len(mapped.Communities),
			EdgeRouteCount: len(mapped.EdgeRoutes),
		},
	}, nil
}

func ComputeIncremental(ctx context.Context, provider Provider, layouter Layouter, previous *Result, changes IncrementalChangeSet, opts Options) (*IncrementalResult, error) {
	opts = opts.withDefaults()

	// D9 前提：先算 diff 再决定档位，diff 为空就什么都不做（零动作，不重算）。
	if previous != nil && len(previous.Nodes) > 0 && isEmptyChangeSet(changes) {
		return &IncrementalResult{
			Result:        previous,
			FullRecompute: false,
			Decision:      RelayoutDecision{Tier: TierNone, Reason: "diff 为空，零动作"},
		}, nil
	}

	current, err := Compute(ctx, provider, layouter, opts)
	if err != nil {
		return nil, err
	}

	decision := DecideRelayout(changes, previous, current, opts)
	switch decision.Tier {
	case TierNone:
		// 兜底：理论上已被上面的空 diff 分支拦截。
		return &IncrementalResult{Result: previous, FullRecompute: false, Decision: decision}, nil
	case TierFullRedraw:
		return &IncrementalResult{Result: current, FullRecompute: true, Decision: decision}, nil
	default:
		affected := affectedCommunities(previous.Nodes, current.Nodes, changes)
		composed := composeIncrementalResult(previous, current, affected)
		return &IncrementalResult{
			Result:              composed,
			FullRecompute:       false,
			AffectedCommunities: sortedSetKeys(affected),
			Decision:            decision,
		}, nil
	}
}

func readGraph(ctx context.Context, provider Provider) (map[string]Node, []Edge, error) {
	if provider == nil {
		return nil, nil, fmt.Errorf("layout provider is nil")
	}
	nodes := map[string]Node{}
	if err := provider.ForEachNode(ctx, func(n Node) error {
		if n.Deleted {
			return nil
		}
		n.ID = strings.TrimSpace(n.ID)
		if n.ID == "" {
			return nil
		}
		n.PackageID = strings.TrimSpace(n.PackageID)
		n.FileID = strings.TrimSpace(n.FileID)
		n.FilePath = strings.TrimSpace(n.FilePath)
		n.QualifiedName = strings.TrimSpace(n.QualifiedName)
		n.Name = strings.TrimSpace(n.Name)
		if n.PackageID == "" {
			n.PackageID = inferPackageID(n)
		}
		if n.FileID == "" {
			n.FileID = inferFileID(n)
		}
		nodes[n.ID] = n
		return nil
	}); err != nil {
		return nil, nil, err
	}

	edges := make([]Edge, 0)
	if err := provider.ForEachEdge(ctx, func(e Edge) error {
		if _, ok := nodes[e.SourceID]; !ok {
			return nil
		}
		if _, ok := nodes[e.TargetID]; !ok {
			return nil
		}
		if e.Weight <= 0 {
			e.Weight = 1
		}
		edges = append(edges, e)
		return nil
	}); err != nil {
		return nil, nil, err
	}
	sort.Slice(edges, func(i, j int) bool {
		if edges[i].SourceID != edges[j].SourceID {
			return edges[i].SourceID < edges[j].SourceID
		}
		if edges[i].TargetID != edges[j].TargetID {
			return edges[i].TargetID < edges[j].TargetID
		}
		return edges[i].Kind < edges[j].Kind
	})
	return nodes, edges, nil
}

func collectPackages(nodes map[string]Node) []string {
	set := map[string]bool{}
	for _, n := range nodes {
		set[canonicalPackage(n)] = true
	}
	out := make([]string, 0, len(set))
	for id := range set {
		out = append(out, id)
	}
	sort.Strings(out)
	return out
}

func normalizeCommunities(result CommunityDetection) map[string]string {
	groups := map[string][]string{}
	for nodeID, communityID := range result.Assignment {
		groups[communityID] = append(groups[communityID], nodeID)
	}
	type group struct {
		key   string
		nodes []string
	}
	ordered := make([]group, 0, len(groups))
	for key, ns := range groups {
		sort.Strings(ns)
		ordered = append(ordered, group{key: key, nodes: ns})
	}
	sort.Slice(ordered, func(i, j int) bool {
		if len(ordered[i].nodes) != len(ordered[j].nodes) {
			return len(ordered[i].nodes) > len(ordered[j].nodes)
		}
		return ordered[i].nodes[0] < ordered[j].nodes[0]
	})
	out := map[string]string{}
	for i, g := range ordered {
		id := fmt.Sprintf("c%04d", i)
		for _, nodeID := range g.nodes {
			out[nodeID] = id
		}
	}
	return out
}

// aggregateCommunityEdges 把原始边端点经 nodeCommunity（File+符号+包→社区）映射到社区，
// 逐语义类统计社区间边数。符号端点经其所属文件的社区归属计入（边上卷到文件级的社区层投影）。
func aggregateCommunityEdges(edges []Edge, nodeCommunity map[string]string) []CommunityEdgeAggregate {
	counts := map[[3]string]int{}
	for _, e := range edges {
		a := nodeCommunity[e.SourceID]
		b := nodeCommunity[e.TargetID]
		if a == "" || b == "" || a == b {
			continue
		}
		if b < a {
			a, b = b, a
		}
		counts[[3]string{a, b, SemanticClass(e.Kind)}]++
	}
	out := make([]CommunityEdgeAggregate, 0, len(counts))
	for k, n := range counts {
		out = append(out, CommunityEdgeAggregate{
			CommunityA:    k[0],
			CommunityB:    k[1],
			SemanticClass: k[2],
			Weight:        n,
		})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].CommunityA != out[j].CommunityA {
			return out[i].CommunityA < out[j].CommunityA
		}
		if out[i].CommunityB != out[j].CommunityB {
			return out[i].CommunityB < out[j].CommunityB
		}
		return out[i].SemanticClass < out[j].SemanticClass
	})
	return out
}

func structuralPackageDelta(previous, current []Community) int {
	prev := packageSet(previous)
	next := packageSet(current)
	delta := 0
	for pkg := range prev {
		if !next[pkg] {
			delta++
		}
	}
	for pkg := range next {
		if !prev[pkg] {
			delta++
		}
	}
	return delta
}

func packageSet(communities []Community) map[string]bool {
	out := map[string]bool{}
	for _, c := range communities {
		for _, pkg := range c.PackageIDs {
			out[pkg] = true
		}
	}
	return out
}

func affectedCommunities(previous, current map[string]PositionedNode, changes IncrementalChangeSet) map[string]bool {
	out := map[string]bool{}
	mark := func(id string) {
		if p, ok := previous[id]; ok && p.CommunityID != "" {
			out[p.CommunityID] = true
		}
		if p, ok := current[id]; ok && p.CommunityID != "" {
			out[p.CommunityID] = true
		}
	}
	for _, id := range changes.AddedNodeIDs {
		mark(id)
	}
	for _, id := range changes.ModifiedNodeIDs {
		mark(id)
	}
	for _, id := range changes.RemovedNodeIDs {
		mark(id)
	}
	return out
}

func composeIncrementalResult(previous, current *Result, affected map[string]bool) *Result {
	prevCommunities := map[string]Community{}
	for _, c := range previous.Communities {
		prevCommunities[c.ID] = c
	}
	communities := make([]Community, 0, len(current.Communities))
	anchorDelta := map[string][2]float64{}
	for _, c := range current.Communities {
		next := c
		if prev, ok := prevCommunities[c.ID]; ok {
			next.AnchorX = prev.AnchorX
			next.AnchorY = prev.AnchorY
			anchorDelta[c.ID] = [2]float64{prev.AnchorX - c.AnchorX, prev.AnchorY - c.AnchorY}
			// 冻结社区（非受影响）的地块 Bounds 也复用 previous，保证瓦片按
			// layout_version 重产时几何一致（S1 债 1）。受影响社区取 current 新几何。
			if !affected[c.ID] && prev.Bounds.W > 0 {
				next.Bounds = prev.Bounds
			}
		}
		communities = append(communities, next)
	}

	nodes := make(map[string]PositionedNode, len(current.Nodes))
	for id, cur := range current.Nodes {
		prev, hasPrev := previous.Nodes[id]
		stableCommunityID := cur.CommunityID
		if hasPrev && prev.CommunityID != "" {
			stableCommunityID = prev.CommunityID
		}
		if !affected[stableCommunityID] {
			if hasPrev {
				prev.FileID = cur.FileID
				prev.PackageID = cur.PackageID
				nodes[id] = prev
				continue
			}
		}
		if d, ok := anchorDelta[cur.CommunityID]; ok {
			cur.X += d[0]
			cur.Y += d[1]
		}
		nodes[id] = cur
	}
	communitySeen := map[string]bool{}
	for _, c := range communities {
		communitySeen[c.ID] = true
	}
	for _, c := range previous.Communities {
		if communitySeen[c.ID] || affected[c.ID] {
			continue
		}
		for _, n := range nodes {
			if n.CommunityID == c.ID {
				communities = append(communities, c)
				communitySeen[c.ID] = true
				break
			}
		}
	}
	sort.Slice(communities, func(i, j int) bool { return communities[i].ID < communities[j].ID })

	return &Result{
		Nodes:       nodes,
		Communities: communities,
		Aggregates:  current.Aggregates,
		Stats:       current.Stats,
		// Blocks/EdgeRoutes 按社区分治复用（S1 债 1）：受影响社区取 current 新几何，
		// 冻结社区复用 previous 几何，保证瓦片按 layout_version 重产时冻结区
		// 卡片/边路由与节点坐标一致，地标稳定。previous 几何由 readExistingLayout 回灌。
		Blocks:     mergeBlocksByCommunity(previous.Blocks, current.Blocks, affected),
		EdgeRoutes: mergeEdgeRoutesByCommunity(previous.EdgeRoutes, current.EdgeRoutes, previous.Nodes, current.Nodes, affected),
	}
}

// mergeBlocksByCommunity 按社区复用街区几何：受影响社区用 current，冻结社区用
// previous（按 FileID 对齐）。previous 缺失时回退 current（理论上冻结社区文件必在
// previous）。输出按 (community, file) 排序，确定性。
func mergeBlocksByCommunity(previous, current []FileBlock, affected map[string]bool) []FileBlock {
	prevByFile := make(map[string]FileBlock, len(previous))
	for _, b := range previous {
		prevByFile[b.FileID] = b
	}
	out := make([]FileBlock, 0, len(current))
	for _, b := range current {
		if !affected[b.CommunityID] {
			if pb, ok := prevByFile[b.FileID]; ok {
				out = append(out, pb)
				continue
			}
		}
		out = append(out, b)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].CommunityID != out[j].CommunityID {
			return out[i].CommunityID < out[j].CommunityID
		}
		return out[i].FileID < out[j].FileID
	})
	return out
}

// edgeRouteKey 是 EdgeRoute 的确定性键（社区内/间边均唯一）。
func edgeRouteKey(e EdgeRoute) string {
	return e.SourceID + "\x00" + e.TargetID + "\x00" + e.SemanticClass
}

// routeCommunities 返回一条边路由涉及的社区集合：跨区边用 CommunityA/B，区内边用
// 端点节点所属社区（从 nodes 反查）。供增量复用判定。
func routeCommunities(e EdgeRoute, nodes map[string]PositionedNode) []string {
	if e.CrossCommunity {
		return []string{e.CommunityA, e.CommunityB}
	}
	if n, ok := nodes[e.SourceID]; ok && n.CommunityID != "" {
		return []string{n.CommunityID}
	}
	if n, ok := nodes[e.TargetID]; ok && n.CommunityID != "" {
		return []string{n.CommunityID}
	}
	return nil
}

// mergeEdgeRoutesByCommunity 按涉及社区复用边路由：任一涉及社区受影响则取 current（需
// 重布），全部冻结则复用 previous（按 key 对齐）。输出按 key 排序，确定性。
func mergeEdgeRoutesByCommunity(previous, current []EdgeRoute, prevNodes, curNodes map[string]PositionedNode, affected map[string]bool) []EdgeRoute {
	prevByKey := make(map[string]EdgeRoute, len(previous))
	for i := range previous {
		e := previous[i]
		prevByKey[edgeRouteKey(e)] = e
	}
	out := make([]EdgeRoute, 0, len(current))
	for i := range current {
		e := current[i]
		comms := routeCommunities(e, curNodes)
		anyAffected := false
		for _, c := range comms {
			if affected[c] {
				anyAffected = true
				break
			}
		}
		if !anyAffected {
			if pe, ok := prevByKey[edgeRouteKey(e)]; ok {
				out = append(out, pe)
				continue
			}
		}
		out = append(out, e)
	}
	sort.Slice(out, func(i, j int) bool { return edgeRouteKey(out[i]) < edgeRouteKey(out[j]) })
	_ = prevNodes
	return out
}

func sortedSetKeys(values map[string]bool) []string {
	out := make([]string, 0, len(values))
	for value := range values {
		out = append(out, value)
	}
	sort.Strings(out)
	return out
}

func SemanticClass(kind string) string {
	switch strings.ToUpper(kind) {
	case "CONTAINS", "DEFINES", "DECLARES":
		return "structure"
	case "CALLS", "LAUNCHES", "DEFERS":
		return "call"
	case "IMPLEMENTS", "EXTENDS", "EMBEDS", "OVERRIDES", "ALIASES", "UNDERLYING", "FIELD_OF_TYPE", "CONSTRAINS", "TYPE_PARAM_OF", "PROMOTES":
		return "type"
	case "READS", "WRITES", "SENDS_TO", "RECEIVES_FROM", "CAPTURES", "SELECTS":
		return "data_flow"
	case "CFG_NEXT", "CFG_TRUE", "CFG_FALSE":
		return "control_flow"
	default:
		return "other"
	}
}

func canonicalPackage(n Node) string {
	if n.Kind == KindPackage || n.Kind == KindModule {
		if n.ID != "" {
			return n.ID
		}
	}
	if n.PackageID != "" {
		return n.PackageID
	}
	return inferPackageID(n)
}

func inferPackageID(n Node) string {
	for _, v := range []string{n.QualifiedName, n.FilePath, n.FileID, n.ID} {
		v = strings.TrimSpace(v)
		if v == "" {
			continue
		}
		if n.Kind == KindPackage || n.Kind == KindModule {
			return v
		}
		if strings.Contains(v, "/") {
			dir := path.Dir(v)
			if dir != "." && dir != "/" {
				return dir
			}
		}
		if i := strings.LastIndex(v, "."); i > 0 {
			return v[:i]
		}
	}
	return "root"
}

// canonicalFile 是文件节点与其符号共享的文件键（优先 FileID/FilePath，使文件节点与
// 其符号聚到同一街区；旧版「File 节点优先 ID」会把文件与符号分到不同街区，已修正）。
func canonicalFile(n Node) string {
	if n.FileID != "" {
		return n.FileID
	}
	if n.FilePath != "" {
		return n.FilePath
	}
	if n.Kind == KindFile && n.ID != "" {
		return n.ID
	}
	return "nofile:" + n.ID
}

func inferFileID(n Node) string {
	if n.FileID != "" {
		return n.FileID
	}
	if n.FilePath != "" {
		return n.FilePath
	}
	if n.Kind == KindFile {
		return n.ID
	}
	return "nofile:" + n.ID
}

// countFiles 统计楼的数量 = File 节点数（楼 = File 节点；符号是 z3 房间，不计为楼）。
func countFiles(nodes map[string]Node) int {
	files := map[string]bool{}
	for _, n := range nodes {
		if n.Kind != KindFile {
			continue
		}
		files[canonicalFile(n)] = true
	}
	return len(files)
}

func sortNodes(nodes []Node) {
	sort.Slice(nodes, func(i, j int) bool {
		ri, rj := kindRank(nodes[i].Kind), kindRank(nodes[j].Kind)
		if ri != rj {
			return ri < rj
		}
		ni, nj := displayName(nodes[i]), displayName(nodes[j])
		if ni != nj {
			return ni < nj
		}
		return nodes[i].ID < nodes[j].ID
	})
}

func kindRank(k NodeKind) int {
	switch k {
	case KindPackage, KindModule:
		return 0
	case KindFile:
		return 1
	case KindClass, KindStruct, KindInterface, KindEnum, KindTypeAlias, KindNamedType:
		return 2
	case KindFunction, KindMethod:
		return 3
	case KindField, KindVariable, KindConstant:
		return 4
	default:
		return 9
	}
}

func displayName(n Node) string {
	if n.QualifiedName != "" {
		return n.QualifiedName
	}
	if n.Name != "" {
		return n.Name
	}
	return n.ID
}
