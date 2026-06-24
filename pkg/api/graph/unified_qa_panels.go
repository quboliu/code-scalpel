package graph

import (
	"fmt"
	"sort"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
)

// qaPanels reconstructs the QA side-panel data (sources / graph / cypher / pipeline)
// the QA frontend renders, from the unified loop's graph-query tool results.
//
// Design (ADR 0016 §十, zero functional loss vs the legacy rag path): the loop carries
// each tool's *concrete typed result* on StepCompleteData.Result (e.g.
// []query.EntitySummary, *neo4jclient.CypherQueryResult). This accumulator
// type-switches on those concrete types — it never re-parses the (truncated) Output
// string. That eliminates the old "guess the JSON shape per tool" fragility and makes
// the panels exact rather than best-effort.
//
// Why an accumulator and not a pure per-event translate: the legacy rag path emitted
// retrieval / graph / pipeline once at the very end (from the final QAResponse) and
// folded cypher rows into the terminal `done`. The unified loop instead exposes each
// graph query as a step_complete mid-stream. We harvest panel data as the typed results
// arrive, emit retrieval / graph incrementally (the frontend's handlers are last-write-
// wins / additive-guarded), and flush cypher + pipeline at the terminal moment.
type qaPanels struct {
	// sources is keyed by a stable identity (id || qualified_name || name|file) so
	// repeated entity/package queries across steps de-duplicate instead of stacking.
	sources    []QASource
	sourceSeen map[string]bool

	// entityIDs collects the real neo4j element ids surfaced by entity tools, used to
	// fetch the subgraph edges (parity with the legacy graph-enrichment path).
	entityIDs   []string
	entityIDSet map[string]bool

	// graph nodes/edges. Nodes come from typed entity results and from execute_cypher
	// rows that returned node shapes; edges come from GetSubgraphByEntityIDs over the
	// collected entity ids. De-duplicated by node id / edge (source,target,type).
	graphNodes []map[string]any
	graphEdges []map[string]any
	nodeSeen   map[string]bool
	edgeSeen   map[string]bool

	// cypher holds the most-recent successful execute_cypher result, surfaced on the
	// terminal `done` event (matching the legacy contract where one query backs the table).
	cypher    string
	columns   []string
	rows      [][]any
	totalRows int
	hasCypher bool

	// pipeline accumulates one step per executed tool, synthesized from the real loop
	// steps (tool name + duration), flushed as a `pipeline` event on session_done with
	// the session's token usage (parity with the legacy execution-chain panel).
	pipelineSteps []map[string]any

	// retrievalSteps holds the per-channel retrieval metric rows (向量语义检索 / 全文关键词
	// 检索 / 图谱邻居扩展 / 三路 RRF 融合) harvested from a hybrid_retrieve tool's
	// *rag.HybridRetrieveResult.Meta. These restore the legacy rag.Pipeline pipeline rows
	// (零降级 #1+#2). Flushed ahead of the tool/synthesis steps in flushPipeline so the
	// execution chain reads retrieval-first exactly like the legacy panel.
	retrievalSteps []map[string]any

	// subgraph fetches edges/nodes for a set of entity element ids. Injected by the
	// service (closing over the read-model reader + projectID + ctx). nil disables edge enrichment.
	subgraph subgraphFetcher
}

// subgraphFetcher resolves a set of entity element ids into a graph subgraph (nodes +
// edges). Kept as a func so the panel
// builder is unit-testable without a live neo4j client.
type subgraphFetcher func(entityIDs []string) (*neo4jclient.GraphData, error)

func newQAPanels() *qaPanels {
	return &qaPanels{
		sourceSeen:  map[string]bool{},
		entityIDSet: map[string]bool{},
		nodeSeen:    map[string]bool{},
		edgeSeen:    map[string]bool{},
	}
}

// observeStepStart records the Cypher query string for the cypher panel. Called for the
// execute_cypher tool when its args arrive (the typed result has no query text).
func (p *qaPanels) noteCypherQuery(toolName, cypher string) {
	if p == nil || toolName != "execute_cypher" {
		return
	}
	if c := strings.TrimSpace(cypher); c != "" {
		p.cypher = c
	}
}

// observeStepComplete inspects one finished graph-query tool step and harvests panel
// data from its concrete typed result. It emits retrieval / graph incrementally; cypher
// rows are held for the terminal `done`. It also records a pipeline step for every tool.
func (p *qaPanels) observeStepComplete(d agent.StepCompleteData, eventCb rag.QAEventCallback) {
	if p == nil {
		return
	}
	// Record the execution-chain step for the pipeline panel (success or failure).
	if d.StepType == "act" && d.ToolName != "" {
		p.pipelineSteps = append(p.pipelineSteps, map[string]any{
			"name":        "工具: " + d.ToolName,
			"channel":     "tool",
			"duration_ms": d.DurationMs,
		})
	}

	if d.Status != "success" || d.Result == nil {
		return
	}

	switch r := d.Result.(type) {
	case []query.EntitySummary:
		// search_entities / list_package_contents after query DTO migration
		p.addQueryEntitySummaries(r, eventCb)
	case []neo4jclient.EntitySummary:
		// legacy analysis reader results
		p.addEntitySummaries(r, eventCb)
	case []neo4jclient.PackageSummary:
		// list_packages
		p.addPackageSummaries(r, eventCb)
	case []neo4jclient.CallerInfo:
		// get_callers / get_callees
		p.addCallerInfos(r, eventCb)
	case []neo4jclient.ImplementorInfo:
		// get_implementations
		p.addImplementorInfos(r, eventCb)
	case []neo4jclient.InterfaceInfo:
		// get_interfaces_of
		p.addInterfaceInfos(r, eventCb)
	case *neo4jclient.CypherQueryResult:
		// execute_cypher
		p.addCypherResult(r, eventCb)
	case *rag.HybridRetrieveResult:
		// hybrid_retrieve — vector + keyword + graph, RRF-fused (零降级 #1+#2)
		p.addHybridRetrieveResult(r, eventCb)
	}
}

// addHybridRetrieveResult maps a hybrid_retrieve tool result into both the sources panel
// (the fused ranked entities) and the pipeline retrieval rows (the three-way metadata).
// This is the equivalent migration of the legacy rag.Pipeline retrieval rows — same row
// names / channels / hit counts / timings (pipeline.go:59-90) — so the QA pipeline panel
// regains the 向量/关键词/图 检索 metrics the unified loop previously lost.
func (p *qaPanels) addHybridRetrieveResult(res *rag.HybridRetrieveResult, eventCb rag.QAEventCallback) {
	if res == nil {
		return
	}

	// Sources: the fused ranked results, de-duplicated against any graph-tool sources.
	changed := false
	for i := range res.Results {
		r := res.Results[i]
		key := firstNonEmpty(r.EntityID, r.QualifiedName, r.Name+"|"+r.File)
		if p.addSourceRow(key, QASource{
			Name:          r.Name,
			QualifiedName: r.QualifiedName,
			EntityType:    r.EntityType,
			File:          r.File,
			StartLine:     r.StartLine,
			EndLine:       r.EndLine,
			Score:         r.Score,
			Source:        firstNonEmpty(r.Source, "hybrid"),
		}) {
			changed = true
		}
	}
	if changed {
		p.emitRetrieval(eventCb)
	}

	// Pipeline retrieval rows: mirror the legacy rag.Pipeline channel rows exactly.
	p.recordRetrievalMetrics(res.Meta)
}

// recordRetrievalMetrics appends the per-channel retrieval rows from RetrievalMetadata,
// matching the legacy rag.Pipeline (pipeline.go:59-90): one row per non-empty channel
// plus the RRF fusion summary. Idempotent-friendly: the most recent hybrid call's metrics
// replace earlier ones so repeated retrievals don't stack contradictory rows.
func (p *qaPanels) recordRetrievalMetrics(meta *rag.RetrievalMetadata) {
	if p == nil || meta == nil {
		return
	}
	steps := make([]map[string]any, 0, 4)
	if meta.VectorHits > 0 {
		steps = append(steps, map[string]any{
			"name": "向量语义检索", "channel": "vector",
			"hit_count": meta.VectorHits, "duration_ms": meta.VectorMs,
		})
	}
	if meta.KeywordHits > 0 {
		steps = append(steps, map[string]any{
			"name": "全文关键词检索", "channel": "keyword",
			"hit_count": meta.KeywordHits, "duration_ms": meta.KeywordMs,
		})
	}
	if meta.GraphHits > 0 {
		steps = append(steps, map[string]any{
			"name": "图谱邻居扩展", "channel": "graph",
			"hit_count": meta.GraphHits, "duration_ms": meta.GraphMs,
		})
	}
	steps = append(steps, map[string]any{
		"name": "三路 RRF 融合", "channel": "rerank",
		"hit_count": meta.FusedTotal, "duration_ms": meta.FusionMs,
		"detail": fmt.Sprintf("向量 %d + 关键词 %d + 图谱 %d → 融合 %d",
			meta.VectorHits, meta.KeywordHits, meta.GraphHits, meta.FusedTotal),
	})
	p.retrievalSteps = steps
}

// --- sources / nodes / entity-id collection per concrete type ---

func (p *qaPanels) addEntitySummaries(items []neo4jclient.EntitySummary, eventCb rag.QAEventCallback) {
	changed := false
	for i := range items {
		e := items[i]
		key := firstNonEmpty(e.ID, e.QualifiedName, e.Name+"|"+e.File)
		if p.addSourceRow(key, QASource{
			Name:          e.Name,
			QualifiedName: e.QualifiedName,
			EntityType:    e.Kind,
			File:          e.File,
			StartLine:     e.StartLine,
			EndLine:       e.EndLine,
			Source:        "graph",
		}) {
			changed = true
		}
		p.collectEntityID(e.ID)
		p.addGraphNode(e.ID, e.Kind, e.Name, map[string]any{
			"qualified_name": e.QualifiedName,
			"file":           e.File,
		})
	}
	if changed {
		p.emitRetrieval(eventCb)
	}
	p.enrichEdgesAndEmitGraph(eventCb)
}

func (p *qaPanels) addQueryEntitySummaries(items []query.EntitySummary, eventCb rag.QAEventCallback) {
	changed := false
	for i := range items {
		e := items[i]
		key := firstNonEmpty(e.ID, e.QualifiedName, e.Name+"|"+e.File)
		if p.addSourceRow(key, QASource{
			Name:          e.Name,
			QualifiedName: e.QualifiedName,
			EntityType:    e.Kind,
			File:          e.File,
			StartLine:     e.StartLine,
			EndLine:       e.EndLine,
			Source:        "graph",
		}) {
			changed = true
		}
		p.collectEntityID(e.ID)
		p.addGraphNode(e.ID, e.Kind, e.Name, map[string]any{
			"qualified_name": e.QualifiedName,
			"file":           e.File,
		})
	}
	if changed {
		p.emitRetrieval(eventCb)
	}
	p.enrichEdgesAndEmitGraph(eventCb)
}

func (p *qaPanels) addPackageSummaries(items []neo4jclient.PackageSummary, eventCb rag.QAEventCallback) {
	changed := false
	for _, pkg := range items {
		key := firstNonEmpty(pkg.Path, pkg.Name)
		if p.addSourceRow(key, QASource{
			Name:          pkg.Name,
			QualifiedName: pkg.Path,
			EntityType:    "Package",
			Source:        "graph",
		}) {
			changed = true
		}
	}
	if changed {
		p.emitRetrieval(eventCb)
	}
}

func (p *qaPanels) addCallerInfos(items []neo4jclient.CallerInfo, eventCb rag.QAEventCallback) {
	changed := false
	for _, c := range items {
		key := firstNonEmpty(c.ID, c.Name+"|"+c.File)
		if p.addSourceRow(key, QASource{
			Name:       c.Name,
			EntityType: c.Kind,
			File:       c.File,
			StartLine:  c.StartLine,
			Source:     "graph",
		}) {
			changed = true
		}
		p.collectEntityID(c.ID)
		p.addGraphNode(c.ID, c.Kind, c.Name, map[string]any{"file": c.File})
	}
	if changed {
		p.emitRetrieval(eventCb)
	}
	p.enrichEdgesAndEmitGraph(eventCb)
}

func (p *qaPanels) addImplementorInfos(items []neo4jclient.ImplementorInfo, eventCb rag.QAEventCallback) {
	changed := false
	for _, im := range items {
		key := firstNonEmpty(im.TypeID, im.TypeName+"|"+im.File)
		if p.addSourceRow(key, QASource{
			Name:       im.TypeName,
			EntityType: im.Kind,
			File:       im.File,
			StartLine:  im.StartLine,
			Source:     "graph",
		}) {
			changed = true
		}
		p.collectEntityID(im.TypeID)
		p.addGraphNode(im.TypeID, im.Kind, im.TypeName, map[string]any{"file": im.File})
	}
	if changed {
		p.emitRetrieval(eventCb)
	}
	p.enrichEdgesAndEmitGraph(eventCb)
}

func (p *qaPanels) addInterfaceInfos(items []neo4jclient.InterfaceInfo, eventCb rag.QAEventCallback) {
	changed := false
	for _, in := range items {
		key := firstNonEmpty(in.InterfaceID, in.InterfaceName+"|"+in.File)
		if p.addSourceRow(key, QASource{
			Name:          in.InterfaceName,
			QualifiedName: in.InterfaceName,
			EntityType:    "Interface",
			File:          in.File,
			Source:        "graph",
		}) {
			changed = true
		}
		p.collectEntityID(in.InterfaceID)
		p.addGraphNode(in.InterfaceID, "Interface", in.InterfaceName, map[string]any{"file": in.File})
	}
	if changed {
		p.emitRetrieval(eventCb)
	}
	p.enrichEdgesAndEmitGraph(eventCb)
}

// addCypherResult stores the cypher table for the terminal `done` and mines node shapes
// out of the rows for the graph panel.
func (p *qaPanels) addCypherResult(res *neo4jclient.CypherQueryResult, eventCb rag.QAEventCallback) {
	if res == nil {
		return
	}
	if len(res.Columns) > 0 {
		p.columns = res.Columns
		p.rows = res.Rows
		p.totalRows = res.TotalRows
		if p.totalRows == 0 {
			p.totalRows = len(res.Rows)
		}
		p.hasCypher = true
	}
	// Mine neo4j node maps (tagged with _labels) and relationship maps (tagged with
	// _startElementId) out of the serialized rows. Nodes contribute graph nodes + their
	// element ids; relationship cells contribute edges directly.
	changed := false
	for _, row := range res.Rows {
		for _, cell := range row {
			if p.harvestGraphValue(cell) {
				changed = true
			}
		}
	}
	// Subgraph edge enrichment over the collected element ids (parity with the entity-tool
	// path): a query that returns nodes without explicit relationship objects still gets the
	// edges between them. enrichEdgesAndEmitGraph emits the graph panel.
	if changed {
		p.enrichEdgesAndEmitGraph(eventCb)
	}
}

// harvestGraphValue recursively pulls neo4j node and relationship maps out of a serialized
// cypher cell. The neo4j serializer tags nodes with `_labels` and relationships with
// `_type` + `_startElementId`/`_endElementId`. Returns true if it added a node or edge.
func (p *qaPanels) harvestGraphValue(v any) bool {
	switch val := v.(type) {
	case map[string]any:
		if _, isNode := val["_labels"]; isNode {
			return p.addNodeFromMap(val)
		}
		// A serialized relationship carries _type plus the start/end node element ids.
		if _, isRel := val["_startElementId"]; isRel {
			return p.addEdgeFromMap(val)
		}
		added := false
		for _, inner := range val {
			if p.harvestGraphValue(inner) {
				added = true
			}
		}
		return added
	case []any:
		added := false
		for _, inner := range val {
			if p.harvestGraphValue(inner) {
				added = true
			}
		}
		return added
	}
	return false
}

// addNodeFromMap converts a serialized neo4j node map into a graph-node and collects its
// neo4j element id for edge enrichment. The node id is the neo4j elementId (_elementId) so
// it lives in the same id space as GetSubgraphByEntityIDs and cypher relationship start/end
// ids; the domain `id` property is preserved in props. Falls back to the domain id /
// qualified_name when no element id is present (e.g. legacy serializations).
func (p *qaPanels) addNodeFromMap(m map[string]any) bool {
	id, _ := m["_elementId"].(string)
	if id == "" {
		id, _ = m["id"].(string)
	}
	if id == "" {
		id, _ = m["qualified_name"].(string)
	}
	typ := ""
	if labels, ok := m["_labels"].([]any); ok {
		for _, l := range labels {
			if s, ok := l.(string); ok && s != "" && s != "Entity" {
				typ = s
				break
			}
		}
		if typ == "" && len(labels) > 0 {
			typ, _ = labels[0].(string)
		}
	}
	name, _ := m["name"].(string)
	props := map[string]any{}
	for k, pv := range m {
		if k == "_labels" || k == "_elementId" {
			continue
		}
		props[k] = pv
	}
	// Collect the element id (not the domain id) so >=2 cypher-returned nodes trigger the
	// subgraph edge fetch, which keys on elementId(n).
	if eid, _ := m["_elementId"].(string); eid != "" {
		p.collectEntityID(eid)
	}
	return p.addGraphNode(id, typ, name, props)
}

// addEdgeFromMap converts a serialized neo4j relationship map into a graph edge. source /
// target are the relationship's start / end node element ids (same space as the cypher node
// ids and GetSubgraphByEntityIDs), type is the relationship type — matching the frontend
// graph.edges {source, target, type} contract.
func (p *qaPanels) addEdgeFromMap(m map[string]any) bool {
	source, _ := m["_startElementId"].(string)
	target, _ := m["_endElementId"].(string)
	typ, _ := m["_type"].(string)
	var props map[string]any
	if pm, ok := m["_props"].(map[string]any); ok && len(pm) > 0 {
		props = pm
	}
	return p.addGraphEdge(source, target, typ, props)
}

// --- low-level accumulators ---

func (p *qaPanels) addSourceRow(key string, src QASource) bool {
	if key == "" || p.sourceSeen[key] {
		return false
	}
	p.sourceSeen[key] = true
	p.sources = append(p.sources, src)
	return true
}

func (p *qaPanels) collectEntityID(id string) {
	if id == "" || p.entityIDSet[id] {
		return
	}
	p.entityIDSet[id] = true
	p.entityIDs = append(p.entityIDs, id)
}

func (p *qaPanels) addGraphNode(id, typ, name string, props map[string]any) bool {
	if id == "" || p.nodeSeen[id] {
		return false
	}
	if name == "" {
		name = id
	}
	if props == nil {
		props = map[string]any{}
	}
	p.nodeSeen[id] = true
	p.graphNodes = append(p.graphNodes, map[string]any{
		"id":         id,
		"type":       typ,
		"name":       name,
		"properties": props,
	})
	return true
}

func (p *qaPanels) addGraphEdge(source, target, typ string, props map[string]any) bool {
	key := source + "\x00" + target + "\x00" + typ
	if source == "" || target == "" || p.edgeSeen[key] {
		return false
	}
	p.edgeSeen[key] = true
	edge := map[string]any{"source": source, "target": target, "type": typ}
	if len(props) > 0 {
		edge["properties"] = props
	}
	p.graphEdges = append(p.graphEdges, edge)
	return true
}

// --- emission ---

func (p *qaPanels) emitRetrieval(eventCb rag.QAEventCallback) {
	eventCb(rag.QAEvent{Type: "retrieval", Data: map[string]any{"sources": p.sources}})
}

// enrichEdgesAndEmitGraph fetches the subgraph over the collected entity ids (parity
// with the legacy graph-enrichment path, which took a subgraph to obtain edges) and
// emits the graph panel. Best-effort only for the edge fetch: on failure the nodes
// (and the answer) are unaffected.
func (p *qaPanels) enrichEdgesAndEmitGraph(eventCb rag.QAEventCallback) {
	if p.subgraph != nil && len(p.entityIDs) >= 2 {
		if gd, err := p.subgraph(p.entityIDs); err == nil && gd != nil {
			for _, n := range gd.Nodes {
				p.addGraphNode(n.ID, n.Type, n.Name, n.Properties)
			}
			for _, e := range gd.Edges {
				p.addGraphEdge(e.Source, e.Target, e.Type, e.Properties)
			}
		}
	}
	p.emitGraph(eventCb)
}

func (p *qaPanels) emitGraph(eventCb rag.QAEventCallback) {
	if len(p.graphNodes) == 0 {
		return
	}
	// Stable order so repeated emits don't reshuffle the rendered graph.
	sort.SliceStable(p.graphNodes, func(i, j int) bool {
		return p.graphNodes[i]["id"].(string) < p.graphNodes[j]["id"].(string)
	})
	eventCb(rag.QAEvent{Type: "graph", Data: map[string]any{
		"nodes": p.graphNodes,
		"edges": p.graphEdges,
	}})
}

// flushPipeline builds the execution-chain `pipeline` event from the real tool steps,
// appending the synthesis step and folding in the session's token usage. Mirrors the
// legacy PipelineMetadata shape the frontend reads (steps / total_ms / usage).
func (p *qaPanels) flushPipeline(totalMs int64, promptTokens, completionTokens int) map[string]any {
	if p == nil {
		return nil
	}
	steps := make([]map[string]any, 0, len(p.retrievalSteps)+len(p.pipelineSteps)+1)
	// Retrieval rows first (向量/关键词/图/RRF), mirroring the legacy rag.Pipeline order
	// where retrieval metrics precede the tool/LLM rows (零降级 #1+#2).
	steps = append(steps, p.retrievalSteps...)
	steps = append(steps, p.pipelineSteps...)
	// The unified loop always ends with an LLM synthesis pass (parity with legacy).
	steps = append(steps, map[string]any{"name": "LLM 综合推理", "channel": "llm"})

	data := map[string]any{
		"steps":    steps,
		"total_ms": totalMs,
	}
	if promptTokens > 0 || completionTokens > 0 {
		data["usage"] = map[string]any{
			"prompt_tokens":     promptTokens,
			"completion_tokens": completionTokens,
			"total_tokens":      promptTokens + completionTokens,
		}
	}
	return data
}

// flushDone builds the terminal `done` payload, folding in the cypher table the same way
// the legacy handler does (cypher + columns + rows + total_rows).
func (p *qaPanels) flushDone() map[string]any {
	done := map[string]any{}
	if p == nil || !p.hasCypher {
		return done
	}
	done["columns"] = p.columns
	done["rows"] = p.rows
	done["total_rows"] = p.totalRows
	if p.cypher != "" {
		done["cypher"] = p.cypher
	}
	return done
}

// firstNonEmpty returns the first non-empty string from the arguments.
func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}
