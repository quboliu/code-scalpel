package graph

import (
	"fmt"
	"math"
	"path"
	"sort"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

const (
	cardsUaCodeTourMaxSteps   = 8
	cardsUaCodeTourSampleSize = 5

	// cardsUaExternalPackageLayer is the single grouping id every external package
	// (stdlib / third-party reached only through IMPORTS, i.e. no contained file
	// node) collapses into, so the structural view shows one "External" layer
	// instead of one garbage layer per raw import-path package id.
	cardsUaExternalPackageLayer = "External"
	// cardsUaRootPackageLayer is the grouping id for module-root files (a source
	// file directly under the extraction root, no sub-directory).
	cardsUaRootPackageLayer = "(root)"
)

// BuildCardsUaCodeGraph derives a UA-shaped CodeGraph read model from the
// dedicated Code Display Projection (task 202606201505). It no longer reuses the
// KnowledgeGraph fetch: package/file/symbol membership comes from the projection's
// explicit maps (not edge-recovery guessing); IMPORTS are aggregated into
// package→package dependency edges (not symbol relations); family colors, real
// structural metrics and per-node sampling diagnostics are surfaced on CodeMeta.
func BuildCardsUaCodeGraph(project *models.Project, projection *query.CodeDisplayProjection, version string) *CardsUaCodeGraphResponse {
	if projection == nil {
		projection = &query.CodeDisplayProjection{}
	}
	if strings.TrimSpace(version) == "" {
		version = "unknown"
	}

	nodes := graphNodesFromQuery(projection.Nodes)
	nodesByID := make(map[string]GraphNode, len(nodes))
	packages := make(map[string]GraphNode)
	files := make(map[string]GraphNode)
	for _, node := range nodes {
		if strings.TrimSpace(node.ID) == "" {
			continue
		}
		nodesByID[node.ID] = node
		switch {
		case isCardsUaPackageNode(node):
			packages[node.ID] = node
		case isCardsUaFileNode(node):
			files[node.ID] = node
		}
	}

	// Explicit membership from the projection (raw package ids). No single-pass
	// containment-edge propagation guessing — the projection resolved every
	// symbol's file (by path) and package (file -> CONTAINS package) directly.
	packageForNode := make(map[string]string, len(nodesByID))
	fileForNode := make(map[string]string, len(nodesByID))
	for id := range packages {
		packageForNode[id] = id
	}
	for fileID := range files {
		if pkg := projection.FilePackage[fileID]; pkg != "" {
			packageForNode[fileID] = pkg
		}
	}
	for symID, pkg := range projection.SymbolPackage {
		if _, ok := nodesByID[symID]; ok && pkg != "" {
			packageForNode[symID] = pkg
		}
	}
	for symID, fileID := range projection.SymbolFile {
		if _, ok := nodesByID[symID]; ok && fileID != "" {
			fileForNode[symID] = fileID
		}
	}

	// Normalize every raw package node id to a clean, GeoJSON-aligned grouping id
	// (repo-relative path). Kept ONLY for re-keying package->package dependency edges
	// (their endpoints are raw package ids); node grouping uses groupForNode below.
	packageGroups := buildCardsUaPackageGroups(packages, files, packageForNode)

	// groupForNode resolves every node's clean grouping id (layer / codeMeta.packageId),
	// language-agnostically, mirroring the Map GeoJSON ground truth (map_geojson.go:
	// `pkg := PackageID; if pkg=="" { pkg = path.Dir(FileID) }`). Real package membership
	// wins, keeping Go/TS grouping identical; rust/cpp/c/python have no
	// Package-CONTAINS-File edges, so each node falls back to the directory of its own
	// source file (joern stores that path in File.name). This is what makes the
	// structural view group into layers for the native non-Go sources.
	groupForNode := make(map[string]string, len(nodesByID))
	for id, node := range nodesByID {
		if g := packageGroups[packageForNode[id]]; g != "" {
			groupForNode[id] = g
			continue
		}
		switch cardsUaCodeRole(node) {
		case "package":
			groupForNode[id] = cardsUaExternalPackageLayer
		case "file":
			groupForNode[id] = cardsUaGroupFromFileNode(node)
		case "symbol":
			if fileNode, ok := files[fileForNode[id]]; ok {
				groupForNode[id] = cardsUaGroupFromFileNode(fileNode)
			}
		}
	}

	// Archive-extracted sources (zip uploads: tokio-tokio-1.41.0/, zod-3.25.76/,
	// fastapi-0.115.14/ ...) carry the archive's top directory as a leading segment on
	// EVERY group. The frontend derives layers from parts[0], so that shared root would
	// collapse the whole project into one layer. Strip that archive-root segment from node
	// grouping AND dependency endpoints (kept consistent). Only a version-looking root is
	// stripped, so a Go repo's meaningful sole top dir (pkg/, internal/) is kept.
	if root := cardsUaArchiveRootSegment(groupForNode); root != "" {
		cardsUaStripLayerPrefix(groupForNode, root)
		cardsUaStripLayerPrefix(packageGroups, root)
	}

	// Family colors by clean group, reusing the Map pkgColors palette so districts
	// share a hue family with the Map (one color per top-level dir).
	colors := pkgColors(distinctPackageGroups(groupForNode))

	// Relation-edge degree (returned graph) + coupling metrics per clean group +
	// per-file symbol counts (real structural metrics, replacing the constant-0
	// geographic spread the frontend used to compute for the native source).
	relDegree := make(map[string]int, len(nodesByID))
	internalEdges := map[string]int{}
	externalEdges := map[string]int{}
	for _, e := range projection.RelationEdges {
		relDegree[e.Source]++
		relDegree[e.Target]++
		gs := groupForNode[e.Source]
		gt := groupForNode[e.Target]
		if gs == "" || gt == "" {
			continue
		}
		if gs == gt {
			internalEdges[gs]++
		} else {
			externalEdges[gs]++
			externalEdges[gt]++
		}
	}
	// 审计 #7：package->package IMPORTS 是真实架构耦合，但此前 spread/cohesion 只数
	// symbol CALLS/RETURNS/IMPLEMENTS/EMBEDS，把 import 耦合排除在外，导致一个 import 很多
	// 别的包的包被误报为"100% 内聚"。把每条 import 折进两端 group 的 external 计数（端点
	// 映射与 buildCardsUaCodeDependencyEdges 一致，跳过空/自环）。
	for _, imp := range projection.PackageImports {
		src := packageGroups[imp.SourceID]
		dst := packageGroups[imp.TargetID]
		if src == "" || dst == "" || src == dst {
			continue
		}
		externalEdges[src] += imp.Count
		externalEdges[dst] += imp.Count
	}
	symbolCountByGroup := map[string]int{}
	fileCountByGroup := map[string]int{}
	fileSymbolCount := map[string]int{}
	for id, node := range nodesByID {
		group := groupForNode[id]
		switch cardsUaCodeRole(node) {
		case "symbol":
			if group != "" {
				symbolCountByGroup[group]++
			}
			if fileID := fileForNode[id]; fileID != "" {
				fileSymbolCount[fileID]++
			}
		case "file":
			if group != "" {
				fileCountByGroup[group]++
			}
		}
	}

	outNodes := make([]CardsUaCodeNode, 0, len(nodesByID))
	for _, node := range sortedGraphNodesByID(nodesByID) {
		role := cardsUaCodeRole(node)
		group := groupForNode[node.ID]
		metric := codeNodeMetrics{
			color:           colors[group],
			displayDegree:   projection.DisplayDegree[node.ID],
			relationDegree:  relDegree[node.ID],
			selectionReason: codeSelectionReasonForNode(projection, node.ID, role),
		}
		switch role {
		case "package":
			metric.symbolCount = symbolCountByGroup[group]
			metric.fileCount = fileCountByGroup[group]
			metric.internalEdges = internalEdges[group]
			metric.externalEdges = externalEdges[group]
			metric.spread, metric.cohesion = codeSpreadCohesion(internalEdges[group], externalEdges[group])
		case "file":
			metric.symbolCount = fileSymbolCount[node.ID]
		}
		outNodes = append(outNodes, cardsUaCodeNodeFromGraphNode(node, role, group, fileForNode[node.ID], metric, project))
	}
	sort.SliceStable(outNodes, func(i, j int) bool {
		return compareCardsUaCodeNodes(outNodes[i], outNodes[j]) < 0
	})

	outEdges := buildCardsUaCodeEdges(projection.RelationEdges, nodesByID)
	dependencyEdges := buildCardsUaCodeDependencyEdges(projection.PackageImports, packageGroups)
	layers := buildCardsUaCodeLayers(outNodes)

	return &CardsUaCodeGraphResponse{
		Version:         "1.0.0",
		Kind:            "code",
		Project:         cardsUaProjectMeta(project, nil, version),
		Nodes:           outNodes,
		Edges:           outEdges,
		DependencyEdges: dependencyEdges,
		Layers:          layers,
		Tour:            buildCardsUaCodeTour(outNodes, outEdges),
		Diagnostics:     buildCardsUaCodeDiagnostics(projection, dependencyEdges),
	}
}

// codeNodeMetrics carries the per-node metrics stamped onto CodeMeta.
type codeNodeMetrics struct {
	color           string
	displayDegree   int
	relationDegree  int
	selectionReason string
	symbolCount     int
	fileCount       int
	internalEdges   int
	externalEdges   int
	spread          float64
	cohesion        float64
}

// distinctPackageGroups returns the deterministic set of non-empty clean group ids.
func distinctPackageGroups(packageGroups map[string]string) []string {
	seen := map[string]struct{}{}
	out := make([]string, 0, len(packageGroups))
	for _, g := range packageGroups {
		if g == "" {
			continue
		}
		if _, ok := seen[g]; ok {
			continue
		}
		seen[g] = struct{}{}
		out = append(out, g)
	}
	sort.Strings(out)
	return out
}

// codeSpreadCohesion derives a structural coupling spread/cohesion (0..1) for a
// package from its symbols' relation edges: cohesion = internal-endpoint share,
// spread = 1 - cohesion (outward coupling). A package with no incident relations
// is treated as fully cohesive (spread 0). This replaces the geographic spread the
// native source could not compute (it has no固化布局), giving an honest software
// metric that fits the frontend's "% cohesion / % spread" labels.
func codeSpreadCohesion(internal, external int) (spread, cohesion float64) {
	incident := 2*internal + external
	if incident == 0 {
		return 0, 1
	}
	cohesion = float64(2*internal) / float64(incident)
	spread = 1 - cohesion
	return roundCodeMetric(spread), roundCodeMetric(cohesion)
}

func roundCodeMetric(v float64) float64 { return math.Round(v*10000) / 10000 }

// codeSelectionReasonForNode returns the node-level sampling reason. Packages and
// files are always fully kept, so they report "all"; symbols carry the projection's
// per-symbol reason (all/top_degree/entrypoint/package_min).
func codeSelectionReasonForNode(projection *query.CodeDisplayProjection, id, role string) string {
	if role == "symbol" {
		if reason, ok := projection.SelectionReason[id]; ok && reason != "" {
			return reason
		}
	}
	return "all"
}

// buildCardsUaCodeDependencyEdges re-keys raw package→package IMPORTS onto the clean
// grouping ids (= layer name / codeMeta.packageId) and merges counts. Endpoints that
// do not normalize to a clean internal group, or self-loops, are dropped.
func buildCardsUaCodeDependencyEdges(imports []query.CodePackageDependency, packageGroups map[string]string) []CardsUaCodeDependencyEdge {
	counts := map[string]int{}
	keys := make([]string, 0, len(imports))
	for _, imp := range imports {
		src := packageGroups[imp.SourceID]
		dst := packageGroups[imp.TargetID]
		if src == "" || dst == "" || src == dst {
			continue
		}
		key := src + "\x00" + dst
		if _, ok := counts[key]; !ok {
			keys = append(keys, key)
		}
		counts[key] += imp.Count
	}
	sort.Strings(keys)
	out := make([]CardsUaCodeDependencyEdge, 0, len(keys))
	for _, key := range keys {
		parts := strings.SplitN(key, "\x00", 2)
		out = append(out, CardsUaCodeDependencyEdge{
			Source:     parts[0],
			Target:     parts[1],
			SourceRole: "package",
			TargetRole: "package",
			RelType:    "imports",
			Count:      counts[key],
		})
	}
	return out
}

// buildCardsUaCodeDiagnostics assembles the budget/sampling honesty envelope.
func buildCardsUaCodeDiagnostics(projection *query.CodeDisplayProjection, deps []CardsUaCodeDependencyEdge) CardsUaCodeDiagnostics {
	roles := make(map[string]CardsUaCodeCount, len(projection.RoleTotals))
	for role, c := range projection.RoleTotals {
		roles[role] = CardsUaCodeCount{Available: c.Available, Returned: c.Returned}
	}
	edges := make(map[string]CardsUaCodeCount, len(projection.EdgeTotals)+1)
	for relType, c := range projection.EdgeTotals {
		edges[strings.ToLower(relType)] = CardsUaCodeCount{Available: c.Available, Returned: c.Returned}
	}
	depReturned := 0
	for _, d := range deps {
		depReturned += d.Count
	}
	edges["dependency"] = CardsUaCodeCount{Available: projection.ImportAvailable, Returned: depReturned}

	budget := projection.Budget
	if strings.TrimSpace(budget.PolicyVersion) == "" {
		budget = query.DefaultCodeDisplayBudget()
	}
	return CardsUaCodeDiagnostics{
		Budget: CardsUaCodeBudget{
			MaxSymbolsTotal:      budget.MaxSymbolsTotal,
			MaxSymbolsPerPackage: budget.MaxSymbolsPerPackage,
			MinSymbolsPerPackage: budget.MinSymbolsPerPackage,
			PolicyVersion:        budget.PolicyVersion,
		},
		Truncated: projection.Truncated,
		Totals:    CardsUaCodeTotals{Roles: roles, Edges: edges},
	}
}

// buildCardsUaPackageGroups maps every package node id to a clean grouping id used
// for codeMeta.packageId, layers and tags. A package is internal iff it contains at
// least one file node; its grouping id is the repo-relative directory of its files
// (e.g. "pkg/agent", "internal/bootstrap"; module-root files -> "(root)"), matching
// the Map GeoJSON packageId convention so the structural view groups by the same
// top-level segment. External packages (no file: stdlib / third-party reached only
// through IMPORTS) collapse into a single shared "External" group instead of leaking
// their raw import-path node id (e.g. "pkg:github.com/org/repo/pkg/agent", "pkg:go/ast")
// whose first '/'-segment produced one garbage layer per package.
//
// The relative path is derived from file paths (not an import-path common-prefix):
// the extraction root ".../source/" is a fixed system marker independent of how
// packages are distributed, so single-package and same-subtree projects normalize
// correctly where a longest-common-prefix would over-strip.
func buildCardsUaPackageGroups(packages, files map[string]GraphNode, packageForNode map[string]string) map[string]string {
	relByPackage := make(map[string]string, len(packages))
	for fileID, fileNode := range files {
		packageID := packageForNode[fileID]
		if packageID == "" {
			continue
		}
		rel := cardsUaGroupFromFileNode(fileNode)
		// Every file of a package shares a directory; on the rare disagreement keep
		// the lexicographically-smallest path so the grouping stays deterministic.
		if existing, ok := relByPackage[packageID]; !ok || rel < existing {
			relByPackage[packageID] = rel
		}
	}
	groups := make(map[string]string, len(packages))
	for packageID := range packages {
		if rel, ok := relByPackage[packageID]; ok {
			groups[packageID] = rel
		} else {
			groups[packageID] = cardsUaExternalPackageLayer
		}
	}
	return groups
}

// cardsUaGroupFromFileNode derives a file node's clean directory grouping id. It reads
// the path joern stores in File.name as a fallback (joern File nodes leave
// file/file_path/path empty), so the same helper works for Go/TS (path in file) and
// rust/cpp/c/python (path in name). Module-root files map to the shared "(root)" layer.
func cardsUaGroupFromFileNode(fileNode GraphNode) string {
	rel := cardsUaPackagePathFromFile(firstStringProperty(fileNode.Properties, "file_path", "file", "path", "name"))
	if rel == "" {
		return cardsUaRootPackageLayer
	}
	return rel
}

// cardsUaPackagePathFromFile derives a package's repo-relative directory from one of
// its source-file paths, reusing normalizeSemanticPath to strip the job extraction
// root (".../source/"), Windows separators and a leading "./". Module-root files
// (no sub-directory) yield "" so the caller can map them to the root layer.
func cardsUaPackagePathFromFile(filePath string) string {
	rel := normalizeSemanticPath(filePath)
	if rel == "" {
		return ""
	}
	dir := path.Dir(rel)
	if dir == "." || dir == "/" {
		return ""
	}
	return strings.Trim(dir, "/")
}

// cardsUaArchiveRootSegment returns the single leading path segment shared by EVERY distinct
// non-special grouping id WHEN that segment looks like an extracted zip's top directory
// (tokio-tokio-1.41.0/, zod-3.25.76/). Returns "" when there is no shared root, fewer than
// two distinct groups, or the shared root is a meaningful dir without a version token (pkg/,
// internal/) — so only archive noise is stripped, never real Go/TS structure.
func cardsUaArchiveRootSegment(groupForNode map[string]string) string {
	var common []string
	distinct := make(map[string]bool)
	for _, g := range groupForNode {
		if g == "" || g == cardsUaRootPackageLayer || g == cardsUaExternalPackageLayer || distinct[g] {
			continue
		}
		distinct[g] = true
		segs := strings.Split(g, "/")
		if common == nil {
			common = append([]string(nil), segs...)
			continue
		}
		n := 0
		for n < len(common) && n < len(segs) && common[n] == segs[n] {
			n++
		}
		common = common[:n]
		if len(common) == 0 {
			return ""
		}
	}
	if len(distinct) < 2 || len(common) == 0 {
		return ""
	}
	if root := common[0]; cardsUaLooksLikeArchiveRoot(root) {
		return root
	}
	return ""
}

// cardsUaLooksLikeArchiveRoot reports whether a path segment looks like an extracted zip's
// top directory — a name-version string carrying both a digit and a '-'/'.' separator
// (tokio-tokio-1.41.0, zod-3.25.76, fastapi-0.115.14). Plain source dirs (pkg, internal,
// tokio, src) have no version token and are kept.
func cardsUaLooksLikeArchiveRoot(seg string) bool {
	hasDigit, hasSep := false, false
	for _, r := range seg {
		switch {
		case r >= '0' && r <= '9':
			hasDigit = true
		case r == '-' || r == '.':
			hasSep = true
		}
	}
	return hasDigit && hasSep
}

// cardsUaStripLayerPrefix removes prefix (a "/"-joined segment sequence) from every
// non-special value; a value equal to the prefix collapses to the shared root layer.
func cardsUaStripLayerPrefix(groups map[string]string, prefix string) {
	for id, g := range groups {
		if g == "" || g == cardsUaRootPackageLayer || g == cardsUaExternalPackageLayer {
			continue
		}
		if g == prefix {
			groups[id] = cardsUaRootPackageLayer
			continue
		}
		groups[id] = strings.TrimPrefix(g, prefix+"/")
	}
}

func cardsUaCodeRole(node GraphNode) string {
	switch {
	case isCardsUaPackageNode(node):
		return "package"
	case isCardsUaFileNode(node):
		return "file"
	default:
		return "symbol"
	}
}

// cardsUaCodeNodeType maps the structural role and original Neo4j type onto the
// UA code display vocabulary. The exact symbol color in Cards still comes from
// CodeMeta.originalType, so this is display vocabulary only.
func cardsUaCodeNodeType(node GraphNode, role string) string {
	switch role {
	case "package":
		return "module"
	case "file":
		return "file"
	default:
		switch strings.ToLower(strings.TrimSpace(node.Type)) {
		case "class", "struct", "interface", "enum", "trait", "type", "namedtype", "typealias", "record":
			return "class"
		default:
			return "function"
		}
	}
}

func cardsUaCodeNodeFromGraphNode(node GraphNode, role, packageID, fileID string, metric codeNodeMetrics, project *models.Project) CardsUaCodeNode {
	filePath := firstStringProperty(node.Properties, "file_path", "file", "path")
	if filePath == "" && role == "file" {
		// joern File nodes carry their repo-relative path in name (file/file_path/path
		// empty); show it so the structural view labels non-Go file buildings correctly.
		filePath = firstStringProperty(node.Properties, "name")
	}
	lineRange := lineRangeFromProperties(node.Properties)
	name := strings.TrimSpace(node.Name)
	if name == "" {
		name = firstStringProperty(node.Properties, "qualified_name", "id")
	}
	if name == "" {
		name = node.ID
	}
	loc := knowledgeIntFromAny(firstAnyProperty(node.Properties, "loc", "lines", "line_count"))
	qualifiedName := firstStringProperty(node.Properties, "qualified_name", "full_name")

	// degree keeps a role-appropriate meaning for existing consumers: symbols ->
	// relation degree, packages -> file count, files -> contained symbol count.
	degree := metric.relationDegree
	switch role {
	case "package":
		degree = metric.fileCount
	case "file":
		degree = metric.symbolCount
	}

	codeMeta := map[string]any{
		"role":            role,
		"originalType":    node.Type,
		"degree":          degree,
		"sourceId":        node.ID,
		"selectionReason": metric.selectionReason,
	}
	if packageID != "" {
		codeMeta["packageId"] = packageID
	}
	if role != "package" && fileID != "" {
		codeMeta["fileId"] = fileID
	}
	if loc > 0 {
		codeMeta["loc"] = loc
	}
	if qualifiedName != "" {
		codeMeta["qualifiedName"] = qualifiedName
	}
	if node.CommunityID != "" {
		codeMeta["communityId"] = node.CommunityID
	}
	if metric.color != "" {
		codeMeta["color"] = metric.color
	}
	switch role {
	case "symbol":
		codeMeta["displayDegree"] = metric.displayDegree
	case "file":
		codeMeta["symbolCount"] = metric.symbolCount
	case "package":
		codeMeta["symbolCount"] = metric.symbolCount
		codeMeta["fileCount"] = metric.fileCount
		codeMeta["internalEdges"] = metric.internalEdges
		codeMeta["externalEdges"] = metric.externalEdges
		codeMeta["spread"] = metric.spread
		codeMeta["cohesion"] = metric.cohesion
	}

	return CardsUaCodeNode{
		ID:            node.ID,
		Type:          cardsUaCodeNodeType(node, role),
		Name:          name,
		FilePath:      filePath,
		LineRange:     lineRange,
		Summary:       cardsUaCodeSummary(node, role, filePath),
		Tags:          stableTags([]string{role, strings.ToLower(node.Type), packageID}),
		Complexity:    complexityForGraphNode(node),
		LanguageNotes: cardsUaLanguageNotes(project),
		CodeMeta:      codeMeta,
	}
}

func cardsUaCodeSummary(node GraphNode, role, filePath string) string {
	if value := firstStringProperty(node.Properties, "summary", "description", "doc", "comment"); value != "" {
		return value
	}
	switch role {
	case "package":
		return strings.TrimSpace(node.Name) + " package grouping derived from Neo4j code facts."
	case "file":
		if filePath != "" {
			return "Source file " + filePath + " derived from the Neo4j code graph."
		}
		return strings.TrimSpace(node.Name) + " source file derived from the Neo4j code graph."
	default:
		parts := []string{node.Type}
		if filePath != "" {
			parts = append(parts, "in "+filePath)
		}
		return strings.Join(parts, " ") + " derived from the Neo4j code graph."
	}
}

// buildCardsUaCodeEdges turns the projection's symbol↔symbol relation edges
// (CALLS/RETURNS/IMPLEMENTS/EMBEDS/EXTENDS/OVERRIDES) into UA code edges. Containment is
// NOT an edge (hierarchy lives on CodeMeta) and IMPORTS is NOT a symbol relation (it becomes
// a package dependency edge), so the projection already excludes both from RelationEdges.
func buildCardsUaCodeEdges(relations []query.GraphEdge, nodesByID map[string]GraphNode) []CardsUaCodeEdge {
	edges := make([]CardsUaCodeEdge, 0, len(relations))
	seen := make(map[string]struct{}, len(relations))
	for _, rel := range relations {
		if _, ok := nodesByID[rel.Source]; !ok {
			continue
		}
		if _, ok := nodesByID[rel.Target]; !ok {
			continue
		}
		if rel.Source == rel.Target {
			continue
		}
		edgeType := cardsUaCodeEdgeType(rel.Type)
		key := edgeType + "\x00" + rel.Source + "\x00" + rel.Target
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		edges = append(edges, CardsUaCodeEdge{
			Source:      rel.Source,
			Target:      rel.Target,
			Type:        edgeType,
			Direction:   "forward",
			Description: strings.TrimSpace(rel.Type),
			Weight:      weightForCodeRelType(rel.Type),
		})
	}
	sort.SliceStable(edges, func(i, j int) bool {
		if edges[i].Type != edges[j].Type {
			return edges[i].Type < edges[j].Type
		}
		if edges[i].Source != edges[j].Source {
			return edges[i].Source < edges[j].Source
		}
		return edges[i].Target < edges[j].Target
	})
	return edges
}

// weightForCodeRelType assigns a deterministic display weight per relation type
// (no edge properties survive the房间级 read, so weight is type-derived).
func weightForCodeRelType(relType string) float64 {
	switch strings.ToUpper(strings.TrimSpace(relType)) {
	case "CALLS":
		return 0.9
	case "EXTENDS":
		return 0.85
	case "IMPLEMENTS":
		return 0.8
	case "OVERRIDES":
		return 0.75
	case "EMBEDS":
		return 0.7
	case "RETURNS":
		return 0.6
	default:
		return 0.5
	}
}

// cardsUaCodeEdgeType maps a Neo4j relationship type onto the UA code edge
// vocabulary. Unknown relationships fall back to "related" so the response never
// carries an out-of-contract edge type (which would invalidate the whole native
// source on the frontend and force a needless GeoJSON fallback).
func cardsUaCodeEdgeType(relType string) string {
	switch normalizeRelType(relType) {
	case "calls", "invokes":
		return "calls"
	case "imports", "import":
		return "imports"
	case "exports", "export":
		return "exports"
	case "implements":
		return "implements"
	case "extends", "inherits", "inherit":
		return "inherits"
	case "overrides", "override":
		return "overrides"
	case "references", "uses", "reads", "depends_on", "depends":
		return "depends_on"
	case "writes", "writes_to":
		return "writes_to"
	case "reads_from":
		return "reads_from"
	case "subscribes":
		return "subscribes"
	case "publishes":
		return "publishes"
	case "configures", "configure":
		return "configures"
	case "tested_by", "tests":
		return "tested_by"
	case "routes", "serves":
		return "routes"
	case "similar_to":
		return "similar_to"
	default:
		return "related"
	}
}

func buildCardsUaCodeLayers(nodes []CardsUaCodeNode) []CardsUaLayer {
	order := make([]string, 0)
	members := make(map[string][]string)
	for i := range nodes {
		node := nodes[i]
		packageID := cardsUaCodePackageID(node)
		if packageID == "" {
			continue
		}
		if _, ok := members[packageID]; !ok {
			order = append(order, packageID)
		}
		members[packageID] = append(members[packageID], node.ID)
	}
	sort.Strings(order)
	layers := make([]CardsUaLayer, 0, len(order))
	for _, packageID := range order {
		nodeIDs := members[packageID]
		if len(nodeIDs) == 0 {
			continue
		}
		// The grouping id (regular package -> repo-relative path, external -> the
		// shared "External" label) is itself the layer name. Naming by the package
		// node's display name instead would let the many external package nodes that
		// share the "External" group overwrite each other (last write wins).
		layers = append(layers, CardsUaLayer{
			ID:          "layer:" + packageID,
			Name:        packageID,
			Description: fmt.Sprintf("%d nodes grouped under %s", len(nodeIDs), packageID),
			NodeIDs:     nodeIDs,
		})
	}
	return layers
}

func buildCardsUaCodeTour(nodes []CardsUaCodeNode, edges []CardsUaCodeEdge) []CardsUaTourStep {
	if len(nodes) == 0 {
		return []CardsUaTourStep{}
	}
	degree := make(map[string]int, len(nodes))
	for _, edge := range edges {
		degree[edge.Source]++
		degree[edge.Target]++
	}
	byRole := map[string][]CardsUaCodeNode{}
	for i := range nodes {
		node := nodes[i]
		role := cardsUaCodeRoleOf(node)
		byRole[role] = append(byRole[role], node)
	}
	steps := make([]CardsUaTourStep, 0, cardsUaCodeTourMaxSteps)
	for _, role := range []string{"package", "file", "symbol"} {
		group := byRole[role]
		if len(group) == 0 {
			continue
		}
		sort.SliceStable(group, func(i, j int) bool {
			if degree[group[i].ID] != degree[group[j].ID] {
				return degree[group[i].ID] > degree[group[j].ID]
			}
			return compareCardsUaCodeNodes(group[i], group[j]) < 0
		})
		limit := min(len(group), cardsUaCodeTourSampleSize)
		nodeIDs := make([]string, 0, limit)
		for i := range group[:limit] {
			node := group[i]
			nodeIDs = append(nodeIDs, node.ID)
		}
		steps = append(steps, CardsUaTourStep{
			Title:          cardsUaTitle(role) + " overview",
			Description:    "Review high-signal " + role + " nodes in the CodeGraph.",
			NodeIDs:        nodeIDs,
			LanguageLesson: "CodeGraph is a read model over package, file, symbol, and relationship facts from Neo4j.",
		})
		if len(steps) >= cardsUaCodeTourMaxSteps {
			break
		}
	}
	for i := range steps {
		steps[i].Order = i + 1
	}
	return steps
}

func cardsUaTitle(value string) string {
	words := strings.Fields(value)
	if len(words) == 0 {
		return ""
	}
	for i, word := range words {
		if word == "" {
			continue
		}
		words[i] = strings.ToUpper(word[:1]) + word[1:]
	}
	return strings.Join(words, " ")
}

func cardsUaCodePackageID(node CardsUaCodeNode) string {
	if node.CodeMeta == nil {
		return ""
	}
	if value, ok := node.CodeMeta["packageId"].(string); ok {
		return strings.TrimSpace(value)
	}
	return ""
}

func cardsUaCodeRoleOf(node CardsUaCodeNode) string {
	if node.CodeMeta == nil {
		return "symbol"
	}
	if value, ok := node.CodeMeta["role"].(string); ok && value != "" {
		return value
	}
	return "symbol"
}

func compareCardsUaCodeNodes(left, right CardsUaCodeNode) int {
	roleRank := map[string]int{"package": 0, "file": 1, "symbol": 2}
	lr, rr := roleRank[cardsUaCodeRoleOf(left)], roleRank[cardsUaCodeRoleOf(right)]
	if lr != rr {
		return lr - rr
	}
	if cmp := strings.Compare(strings.ToLower(left.Name), strings.ToLower(right.Name)); cmp != 0 {
		return cmp
	}
	return strings.Compare(left.ID, right.ID)
}

func sortedGraphNodesByID(nodes map[string]GraphNode) []GraphNode {
	ids := make([]string, 0, len(nodes))
	for id := range nodes {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	out := make([]GraphNode, 0, len(ids))
	for _, id := range ids {
		out = append(out, nodes[id])
	}
	return out
}
