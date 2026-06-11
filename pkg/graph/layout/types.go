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

type Options struct {
	CommunityGap               float64
	FileGap                    float64
	FileWidth                  float64
	SymbolWidth                float64
	SymbolHeight               float64
	StructuralPackageThreshold int
}

func (o Options) withDefaults() Options {
	if o.CommunityGap <= 0 {
		o.CommunityGap = 2600
	}
	if o.FileGap <= 0 {
		o.FileGap = 72
	}
	if o.FileWidth <= 0 {
		o.FileWidth = 260
	}
	if o.SymbolWidth <= 0 {
		o.SymbolWidth = 132
	}
	if o.SymbolHeight <= 0 {
		o.SymbolHeight = 58
	}
	if o.StructuralPackageThreshold <= 0 {
		o.StructuralPackageThreshold = 8
	}
	return o
}

type PositionedNode struct {
	ID          string
	X           float64
	Y           float64
	CommunityID string
	FileID      string
	PackageID   string
}

type Community struct {
	ID             string
	AnchorX        float64
	AnchorY        float64
	PackageIDs     []string
	NodeCount      int
	InternalWeight float64
	ExternalWeight float64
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
}

type Stats struct {
	NodeCount      int
	EdgeCount      int
	PackageCount   int
	FileCount      int
	CommunityCount int
}

func Compute(ctx context.Context, provider Provider, opts Options) (*Result, error) {
	opts = opts.withDefaults()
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
	positioned := layoutNodes(nodes, communities, nodeCommunity, opts)
	aggregates := aggregateCommunityEdges(edges, positioned)

	return &Result{
		Nodes:       positioned,
		Communities: communities,
		Aggregates:  aggregates,
		Stats: Stats{
			NodeCount:      len(nodes),
			EdgeCount:      len(edges),
			PackageCount:   len(packageIDs),
			FileCount:      countFiles(nodes),
			CommunityCount: len(communities),
		},
	}, nil
}

func ComputeIncremental(ctx context.Context, provider Provider, previous *Result, changes IncrementalChangeSet, opts Options) (*IncrementalResult, error) {
	opts = opts.withDefaults()
	current, err := Compute(ctx, provider, opts)
	if err != nil {
		return nil, err
	}
	if previous == nil || len(previous.Nodes) == 0 {
		return &IncrementalResult{Result: current, FullRecompute: true}, nil
	}
	if structuralPackageDelta(previous.Communities, current.Communities) > opts.StructuralPackageThreshold {
		return &IncrementalResult{Result: current, FullRecompute: true}, nil
	}

	affected := affectedCommunities(previous.Nodes, current.Nodes, changes)
	composed := composeIncrementalResult(previous, current, affected)
	return &IncrementalResult{
		Result:              composed,
		FullRecompute:       false,
		AffectedCommunities: sortedSetKeys(affected),
	}, nil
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

func layoutNodes(nodes map[string]Node, communities []Community, nodeCommunity map[string]string, opts Options) map[string]PositionedNode {
	communityByID := map[string]Community{}
	for _, c := range communities {
		communityByID[c.ID] = c
	}
	filesByCommunity := map[string]map[string][]Node{}
	packagesByCommunity := map[string][]Node{}
	for _, n := range nodes {
		commID := nodeCommunity[n.ID]
		switch n.Kind {
		case KindPackage, KindModule:
			packagesByCommunity[commID] = append(packagesByCommunity[commID], n)
		default:
			if filesByCommunity[commID] == nil {
				filesByCommunity[commID] = map[string][]Node{}
			}
			filesByCommunity[commID][canonicalFile(n)] = append(filesByCommunity[commID][canonicalFile(n)], n)
		}
	}

	out := make(map[string]PositionedNode, len(nodes))
	for _, comm := range communities {
		pkgs := packagesByCommunity[comm.ID]
		sortNodes(pkgs)
		for i, n := range pkgs {
			out[n.ID] = PositionedNode{
				ID:          n.ID,
				X:           comm.AnchorX + float64(i%8)*180,
				Y:           comm.AnchorY - 180 - float64(i/8)*88,
				CommunityID: comm.ID,
				FileID:      n.FileID,
				PackageID:   canonicalPackage(n),
			}
		}

		fileIDs := make([]string, 0, len(filesByCommunity[comm.ID]))
		for fileID := range filesByCommunity[comm.ID] {
			fileIDs = append(fileIDs, fileID)
		}
		sort.Strings(fileIDs)
		type rect struct {
			fileID string
			nodes  []Node
			x, y   float64
			w, h   float64
		}
		rects := make([]rect, 0, len(fileIDs))
		totalArea := 0.0
		for _, fileID := range fileIDs {
			ns := filesByCommunity[comm.ID][fileID]
			sortNodes(ns)
			symbols := filterNonFile(ns)
			cols := int(math.Ceil(math.Sqrt(float64(max(1, len(symbols))))))
			w := math.Max(opts.FileWidth, float64(cols)*opts.SymbolWidth+48)
			rows := int(math.Ceil(float64(max(1, len(symbols))) / float64(max(1, cols))))
			h := 86 + float64(rows)*opts.SymbolHeight
			rects = append(rects, rect{fileID: fileID, nodes: ns, w: w, h: h})
			totalArea += w * h
		}
		shelfWidth := math.Max(1200, math.Sqrt(totalArea)*1.35)
		x, y, shelfH := 0.0, 0.0, 0.0
		for i := range rects {
			if x > 0 && x+rects[i].w > shelfWidth {
				x = 0
				y += shelfH + opts.FileGap
				shelfH = 0
			}
			rects[i].x = comm.AnchorX + x
			rects[i].y = comm.AnchorY + y
			x += rects[i].w + opts.FileGap
			shelfH = math.Max(shelfH, rects[i].h)
		}
		for _, r := range rects {
			layoutFileRect(out, nodeCommunity, r.nodes, r.x, r.y, r.w, opts)
		}
	}
	return out
}

func layoutFileRect(out map[string]PositionedNode, nodeCommunity map[string]string, nodes []Node, x, y, w float64, opts Options) {
	sortNodes(nodes)
	fileNodes := make([]Node, 0, 1)
	symbols := make([]Node, 0, len(nodes))
	for _, n := range nodes {
		if n.Kind == KindFile {
			fileNodes = append(fileNodes, n)
		} else {
			symbols = append(symbols, n)
		}
	}
	for i, n := range fileNodes {
		out[n.ID] = PositionedNode{
			ID:          n.ID,
			X:           x + w/2 + float64(i)*24,
			Y:           y + 28,
			CommunityID: nodeCommunity[n.ID],
			FileID:      canonicalFile(n),
			PackageID:   canonicalPackage(n),
		}
	}
	cols := int(math.Max(1, math.Floor((w-48)/opts.SymbolWidth)))
	for i, n := range symbols {
		col := i % cols
		row := i / cols
		out[n.ID] = PositionedNode{
			ID:          n.ID,
			X:           x + 24 + float64(col)*opts.SymbolWidth,
			Y:           y + 76 + float64(row)*opts.SymbolHeight,
			CommunityID: nodeCommunity[n.ID],
			FileID:      canonicalFile(n),
			PackageID:   canonicalPackage(n),
		}
	}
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
	}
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

func filterNonFile(nodes []Node) []Node {
	out := make([]Node, 0, len(nodes))
	for _, n := range nodes {
		if n.Kind != KindFile {
			out = append(out, n)
		}
	}
	return out
}

func containsString(values []string, target string) bool {
	for _, v := range values {
		if v == target {
			return true
		}
	}
	return false
}
