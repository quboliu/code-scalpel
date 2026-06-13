// Package layout provides deterministic, backend-side map layout for code graphs.
package layout

import (
	"context"
	"fmt"
	"math"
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

// Options 控制 ELK 布局（ADR 0023 修订 R）。旧 cartogram/router 的装箱/网格 A* 参数
// （StreetGutter/CommunityMargin/AreaSlack/GridResolution/TurnPenalty）已随退役删除。
type Options struct {
	// FileWidth/FileHeight：文件卡片统一尺寸（R-D3 放弃「面积=代码量」，统一卡片）。
	FileWidth  float64
	FileHeight float64
	// SymbolWidth/SymbolHeight：文件卡片内部符号网格（z3 预留，首期仅排锚点）。
	SymbolWidth  float64
	SymbolHeight float64
	// NodeSpacing：ELK 同层节点间距（elk.spacing.nodeNode）。
	NodeSpacing float64
	// LayerSpacing：ELK 层间距（elk.layered.spacing.nodeNodeBetweenLayers）。
	LayerSpacing float64
	// CommunityPadding：社区容器内边距（elk.padding）。
	CommunityPadding float64
	// CommunityGap：顶层社区间距（ELK 顶层布局的 nodeNode 间距）。
	CommunityGap float64
	// CornerRadius：正交折线固定圆角档（透传前端）。
	CornerRadius float64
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
	if o.SymbolWidth <= 0 {
		o.SymbolWidth = 132
	}
	if o.SymbolHeight <= 0 {
		o.SymbolHeight = 58
	}
	if o.NodeSpacing <= 0 {
		o.NodeSpacing = 60
	}
	if o.LayerSpacing <= 0 {
		o.LayerSpacing = 80
	}
	if o.CommunityPadding <= 0 {
		o.CommunityPadding = 48
	}
	if o.CommunityGap <= 0 {
		o.CommunityGap = 160
	}
	if o.CornerRadius <= 0 {
		o.CornerRadius = 12
	}
	if o.StructuralPackageThreshold <= 0 {
		o.StructuralPackageThreshold = 8
	}
	if o.RedrawOverlapThreshold <= 0 {
		o.RedrawOverlapThreshold = 0.7
	}
	return o
}

// Layouter 是 ELK 布局引擎抽象（设计 R-D4）。实现走 Node ELK CLI 子进程
// （pkg/graph/layout/elk），输入图结构 → 输出世界坐标 + 容器 + 正交边路由。
// layout 包对实现无依赖（proto-free），便于以纯 Go fake 做编排单测。
type Layouter interface {
	Layout(ctx context.Context, graph LayoutGraph) (*LayoutGeometry, error)
}

// LayoutGraph 是喂给 ELK 的图结构：社区=compound 容器，文件=子节点，社区内/间聚合边。
type LayoutGraph struct {
	Communities []LayoutCommunityInput
	InterEdges  []LayoutEdgeInput // 社区间聚合边（端点 = community id）
	Params      LayoutParams
}

type LayoutCommunityInput struct {
	ID         string
	Files      []LayoutNodeInput // 文件卡片（统一尺寸）
	IntraEdges []LayoutEdgeInput // 社区内文件级聚合边（端点 = file id）
	NodeCount  int
}

type LayoutNodeInput struct {
	ID     string
	Width  float64
	Height float64
}

type LayoutEdgeInput struct {
	SourceID      string
	TargetID      string
	SemanticClass string
	Weight        int
}

type LayoutParams struct {
	NodeSpacing      float64
	LayerSpacing     float64
	CommunityPadding float64
	CommunityGap     float64
	CornerRadius     float64
}

// LayoutGeometry 是 ELK 布局产物（世界坐标）。
type LayoutGeometry struct {
	Containers []LayoutContainer
	Nodes      []LayoutPositionedNode
	Edges      []EdgeRoute
}

type LayoutContainer struct {
	ID   string
	Rect Rect
}

type LayoutPositionedNode struct {
	ID          string
	CommunityID string
	Rect        Rect
}

// LayoutLevel 标记节点在地图 LOD 体系中的归属层（D1）。
// z3（符号内部）首期不算坐标不渲染，但 schema 预留。
type LayoutLevel int

const (
	LevelCommunity LayoutLevel = 0 // z0/z1：城市轮廓 / 城区（包）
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
	// Level：节点所属 LOD 层（D1）。符号节点为 LevelSymbol（首期预留）。
	Level LayoutLevel
}

type Community struct {
	ID             string
	AnchorX        float64
	AnchorY        float64
	PackageIDs     []string
	NodeCount      int
	InternalWeight float64
	ExternalWeight float64
	// Bounds：内容驱动撑出的社区地块边界（D3 第 2 步）。AnchorX/Y 为地块中心。
	Bounds Rect
}

// FileBlock 是社区地块内的一个「街区」（一个文件），squarified treemap 排出。
// 面积按符号数加权后 5 档量化（D3），位置为世界坐标矩形。
type FileBlock struct {
	FileID      string
	CommunityID string
	PackageID   string
	Rect        Rect
	SymbolCount int
	// AreaTier：面积量化档位 1..5（D3 稳定性，跨档才触发重排）。
	AreaTier int
	// InteriorAnchorX/Y：z3 文件地块内部展开锚点（首期预留，零迁移）。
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
	// Blocks：文件卡片矩形（ELK 子节点 bounds），按 (community, file) 排序确定性。
	Blocks []FileBlock
	// EdgeRoutes：ELK 正交端口边路由（取代旧 Trunk 捆扎几何）。社区内 + 社区间边，
	// 按 (source, target, class) 排序确定性。R2 瓦片产线消费其 bendpoints/端口/箭头/语义类。
	EdgeRoutes []EdgeRoute
}

// Polyline 是正交折线 + 固定圆角档（透传前端）。
type Polyline struct {
	Points       [][2]float64
	CornerRadius float64
}

// EdgeRoute 是 ELK 正交端口边路由（ADR 0023 修订 R）。取代旧三段式 Trunk/街道捆扎。
// Points 为世界坐标正交折线（含起点 + bendpoints + 终点）；SourcePort/TargetPort 为
// 端点落在节点边界上的端口坐标；Arrow 为目标端箭头朝向；CrossCommunity 区分社区内/间，
// 跨社区时 CommunityA/B 按字典序填（对齐旧 trunk id 习惯，供 R2 干道聚合）。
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
	// CornerRadius：正交折线固定圆角档（透传前端，来自 Options.CornerRadius）。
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
	// EdgeRouteCount：ELK 物化的边路由条数（社区内 + 社区间，可观测）。
	EdgeRouteCount int
}

// Compute 跑一次全量布局（ADR 0023 修订 R）：读图 → Louvain 社区检测 → 构造 ELK
// 图结构（社区=容器、文件=子节点、社区内/间聚合边）→ 子进程 ELK 布局 → 映射进
// Result（节点世界坐标 + 容器 bounds + 正交边路由）。ctx 全程响应取消（贯穿读图、
// ELK 子进程、映射）。layouter 为 ELK 引擎实现（pkg/graph/layout/elk）。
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

	packageIDs := collectPackages(nodes)
	packageEdges := buildPackageEdges(nodes, edges)
	detected := DetectCommunities(packageIDs, packageEdges, LouvainOptions{})
	packageCommunity := normalizeCommunities(detected)

	nodeCommunity := make(map[string]string, len(nodes))
	for id, n := range nodes {
		pkg := canonicalPackage(n)
		comm := packageCommunity[pkg]
		if comm == "" {
			comm = "c0000"
		}
		nodeCommunity[id] = comm
	}

	communities := buildCommunities(nodes, edges, packageCommunity, opts)

	// 构造 ELK 图结构（社区分治：每社区文件数有界 + 顶层社区摆位）。
	graph := buildLayoutGraph(nodes, edges, nodeCommunity, communities, opts)
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	geom, err := layouter.Layout(ctx, graph)
	if err != nil {
		return nil, fmt.Errorf("elk layout: %w", err)
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}

	// 映射 ELK 几何 → Result：文件/符号/包节点世界坐标 + 社区 bounds + 边路由。
	mapped := mapGeometry(nodes, nodeCommunity, communities, geom, opts)
	aggregates := aggregateCommunityEdges(edges, mapped.Nodes)

	return &Result{
		Nodes:       mapped.Nodes,
		Communities: mapped.Communities,
		Aggregates:  aggregates,
		Blocks:      mapped.Blocks,
		EdgeRoutes:  mapped.EdgeRoutes,
		Stats: Stats{
			NodeCount:      len(nodes),
			EdgeCount:      len(edges),
			PackageCount:   len(packageIDs),
			FileCount:      countFiles(nodes),
			CommunityCount: len(communities),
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

func buildPackageEdges(nodes map[string]Node, edges []Edge) []WeightedEdge {
	weights := map[[2]string]float64{}
	for _, e := range edges {
		a := canonicalPackage(nodes[e.SourceID])
		b := canonicalPackage(nodes[e.TargetID])
		if a == "" || b == "" || a == b {
			continue
		}
		if b < a {
			a, b = b, a
		}
		weights[[2]string{a, b}] += e.Weight
	}
	out := make([]WeightedEdge, 0, len(weights))
	for k, w := range weights {
		out = append(out, WeightedEdge{Source: k[0], Target: k[1], Weight: w})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Source != out[j].Source {
			return out[i].Source < out[j].Source
		}
		return out[i].Target < out[j].Target
	})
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

func buildCommunities(nodes map[string]Node, edges []Edge, packageCommunity map[string]string, opts Options) []Community {
	byCommunity := map[string]*Community{}
	for _, n := range nodes {
		pkg := canonicalPackage(n)
		commID := packageCommunity[pkg]
		if commID == "" {
			commID = "c0000"
		}
		comm := byCommunity[commID]
		if comm == nil {
			comm = &Community{ID: commID}
			byCommunity[commID] = comm
		}
		comm.NodeCount++
		if !containsString(comm.PackageIDs, pkg) {
			comm.PackageIDs = append(comm.PackageIDs, pkg)
		}
	}
	for _, e := range edges {
		src := nodes[e.SourceID]
		dst := nodes[e.TargetID]
		a := packageCommunity[canonicalPackage(src)]
		b := packageCommunity[canonicalPackage(dst)]
		if a == "" {
			a = "c0000"
		}
		if b == "" {
			b = "c0000"
		}
		if a == b {
			byCommunity[a].InternalWeight += e.Weight
		} else {
			byCommunity[a].ExternalWeight += e.Weight
			byCommunity[b].ExternalWeight += e.Weight
		}
	}
	out := make([]Community, 0, len(byCommunity))
	for _, comm := range byCommunity {
		sort.Strings(comm.PackageIDs)
		out = append(out, *comm)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].NodeCount != out[j].NodeCount {
			return out[i].NodeCount > out[j].NodeCount
		}
		if out[i].ExternalWeight != out[j].ExternalWeight {
			return out[i].ExternalWeight > out[j].ExternalWeight
		}
		return out[i].PackageIDs[0] < out[j].PackageIDs[0]
	})
	cols := int(math.Ceil(math.Sqrt(float64(len(out)))))
	if cols < 1 {
		cols = 1
	}
	for i := range out {
		row := i / cols
		col := i % cols
		out[i].AnchorX = float64(col) * opts.CommunityGap
		out[i].AnchorY = float64(row) * opts.CommunityGap
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out
}

func aggregateCommunityEdges(edges []Edge, positioned map[string]PositionedNode) []CommunityEdgeAggregate {
	counts := map[[3]string]int{}
	for _, e := range edges {
		src, ok := positioned[e.SourceID]
		if !ok {
			continue
		}
		dst, ok := positioned[e.TargetID]
		if !ok {
			continue
		}
		a, b := src.CommunityID, dst.CommunityID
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

// mergeEdgeRoutesByCommunity 按涉及社区复用 ELK 边路由：任一涉及社区受影响则取
// current（需重布），全部冻结则复用 previous（按 key 对齐）。输出按 key 排序，确定性。
func mergeEdgeRoutesByCommunity(previous, current []EdgeRoute, prevNodes, curNodes map[string]PositionedNode, affected map[string]bool) []EdgeRoute {
	prevByKey := make(map[string]EdgeRoute, len(previous))
	for _, e := range previous {
		prevByKey[edgeRouteKey(e)] = e
	}
	out := make([]EdgeRoute, 0, len(current))
	for _, e := range current {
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

func canonicalFile(n Node) string {
	if n.Kind == KindFile && n.ID != "" {
		return n.ID
	}
	return inferFileID(n)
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

func countFiles(nodes map[string]Node) int {
	files := map[string]bool{}
	for _, n := range nodes {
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

func containsString(values []string, target string) bool {
	for _, v := range values {
		if v == target {
			return true
		}
	}
	return false
}
