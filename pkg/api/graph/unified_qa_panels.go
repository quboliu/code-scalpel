package graph

import (
	"encoding/json"
	"sort"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
)

// qaPanels accumulates the side-panel data (sources / graph / cypher) that the QA
// frontend renders, reconstructed from the unified loop's graph-query tool results.
//
// Why an accumulator and not a pure per-event translate: the legacy rag path emits
// `retrieval` / `graph` / `pipeline` once at the very end (from the final QAResponse),
// and folds cypher rows into the terminal `done` event. The unified loop instead
// exposes each graph query as a `step_complete` event mid-stream. We therefore harvest
// panel data as the tool results arrive, hold it on this accumulator, and flush it at
// the right moment: `retrieval` / `graph` may be emitted incrementally (the frontend's
// handlers are last-write-wins / additive-guarded), while cypher columns/rows must ride
// the single terminal `done` event the frontend reads them from.
//
// Best-effort by construction: the loop truncates a tool result to 4000 chars (and may
// replace an oversized result with a disk-pointer summary) before it reaches us. When
// the JSON no longer parses we simply skip that panel for that step — the answer, memory
// and tool timeline are unaffected. This is the documented "near-equal, not bit-equal"
// gap versus the legacy path (which read the untruncated in-process structs).
type qaPanels struct {
	// sources is keyed by a stable identity (qualified_name||name||file) so repeated
	// entity/package queries across steps de-duplicate instead of stacking.
	sources    []QASource
	sourceSeen map[string]bool

	// graph nodes/edges harvested from execute_cypher rows that returned node/relationship
	// shapes. De-duplicated by node id / edge (source,target,type).
	graphNodes []map[string]any
	graphEdges []map[string]any
	nodeSeen   map[string]bool
	edgeSeen   map[string]bool

	// cypher holds the most-recent successful execute_cypher result, surfaced on the
	// terminal `done` event (matching the legacy contract where one query backs the table).
	cypher     string
	columns    []string
	rows       [][]any
	totalRows  int
	hasCypher  bool
}

func newQAPanels() *qaPanels {
	return &qaPanels{
		sourceSeen: map[string]bool{},
		nodeSeen:   map[string]bool{},
		edgeSeen:   map[string]bool{},
	}
}

// observeStepComplete inspects one finished graph-query tool step and harvests any
// panel data from its (JSON) output. It emits `retrieval` / `graph` incrementally via
// eventCb; cypher rows are held for the terminal `done` (see flushDone).
func (p *qaPanels) observeStepComplete(d agent.StepCompleteData, eventCb rag.QAEventCallback) {
	if p == nil || d.Status != "success" || d.Output == "" {
		return
	}
	switch d.ToolName {
	case "execute_cypher":
		p.observeCypher(d.Output, eventCb)
	case "search_entities", "list_packages", "list_package_contents",
		"get_callers", "get_callees", "get_implementations", "get_interfaces_of":
		p.observeEntities(d.Output, eventCb)
	}
}

// observeCypher parses an execute_cypher result ({columns, rows, total_rows}) and both
// stores it for the cypher/table panel and mines its rows for graph nodes/edges.
func (p *qaPanels) observeCypher(output string, eventCb rag.QAEventCallback) {
	var res struct {
		Columns   []string `json:"columns"`
		Rows      [][]any  `json:"rows"`
		TotalRows int      `json:"total_rows"`
	}
	if err := json.Unmarshal([]byte(output), &res); err != nil {
		return // truncated / non-JSON output — skip (best-effort)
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
	// Mine node/relationship shapes out of the rows for the graph panel. The neo4j
	// serializer tags nodes with `_labels` and relationships with `_type`/`_props`.
	changed := false
	for _, row := range res.Rows {
		for _, cell := range row {
			changed = p.harvestGraphValue(cell) || changed
		}
	}
	if changed {
		p.emitGraph(eventCb)
	}
}

// harvestGraphValue recursively pulls neo4j node maps out of a serialized cypher cell.
// Returns true if it added at least one node. Relationships lack endpoint ids in the
// serialized form, so we only build nodes here (the legacy graph panel is likewise
// node-centric; edges come from the source-enrichment path which we cannot replicate
// without the in-process subgraph fetch — documented gap).
func (p *qaPanels) harvestGraphValue(v any) bool {
	switch val := v.(type) {
	case map[string]any:
		if _, isNode := val["_labels"]; isNode {
			return p.addNode(val)
		}
		added := false
		for _, inner := range val {
			added = p.harvestGraphValue(inner) || added
		}
		return added
	case []any:
		added := false
		for _, inner := range val {
			added = p.harvestGraphValue(inner) || added
		}
		return added
	}
	return false
}

// addNode converts a serialized neo4j node map into the frontend's graph-node shape.
func (p *qaPanels) addNode(m map[string]any) bool {
	id, _ := m["id"].(string)
	if id == "" {
		// Fall back to qualified_name as identity when the node has no id property.
		id, _ = m["qualified_name"].(string)
	}
	if id == "" || p.nodeSeen[id] {
		return false
	}
	typ := ""
	if labels, ok := m["_labels"].([]any); ok && len(labels) > 0 {
		typ, _ = labels[0].(string)
	}
	name, _ := m["name"].(string)
	if name == "" {
		name = id
	}
	props := map[string]any{}
	for k, pv := range m {
		if k == "_labels" {
			continue
		}
		props[k] = pv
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

// observeEntities parses an entity/package tool result into QASource rows for the
// sources panel. Tool outputs are either a JSON array of entities/packages or an object
// wrapping such an array — we probe both.
func (p *qaPanels) observeEntities(output string, eventCb rag.QAEventCallback) {
	entities := extractEntityList(output)
	if len(entities) == 0 {
		return
	}
	changed := false
	for _, e := range entities {
		changed = p.addSource(e) || changed
	}
	if changed {
		eventCb(rag.QAEvent{Type: "retrieval", Data: map[string]any{"sources": p.sources}})
	}
}

// addSource maps one entity/package map to a QASource, de-duplicating by identity.
func (p *qaPanels) addSource(e map[string]any) bool {
	name := firstString(e, "name", "path")
	qn := firstString(e, "qualified_name", "path")
	file := firstString(e, "file")
	entityType := firstString(e, "kind", "type", "entity_type")
	key := qn
	if key == "" {
		key = name + "|" + file
	}
	if key == "" || p.sourceSeen[key] {
		return false
	}
	p.sourceSeen[key] = true
	p.sources = append(p.sources, QASource{
		Name:          name,
		QualifiedName: qn,
		EntityType:    entityType,
		File:          file,
		StartLine:     firstInt(e, "start_line"),
		EndLine:       firstInt(e, "end_line"),
		Score:         0, // graph queries are exact lookups, not scored retrieval
		Source:        "graph",
	})
	return true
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

// flushDone builds the terminal `done` payload, folding in the cypher table the same
// way the legacy handler does (cypher + columns + rows + total_rows).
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

// noteCypherQuery records the actual Cypher string from the tool's input args so the
// cypher panel can show the query (not just its rows). Called from the step_start path.
func (p *qaPanels) noteCypherQuery(toolName, argsJSON string) {
	if p == nil || toolName != "execute_cypher" || argsJSON == "" {
		return
	}
	var args struct {
		Cypher string `json:"cypher"`
	}
	if err := json.Unmarshal([]byte(argsJSON), &args); err == nil && args.Cypher != "" {
		p.cypher = strings.TrimSpace(args.Cypher)
	}
}

// --- small JSON helpers ---

// extractEntityList coerces a tool output into a list of entity maps, accepting either a
// bare JSON array or an object whose first array-valued field holds the entities.
func extractEntityList(output string) []map[string]any {
	trimmed := strings.TrimSpace(output)
	if trimmed == "" {
		return nil
	}
	if strings.HasPrefix(trimmed, "[") {
		var arr []map[string]any
		if err := json.Unmarshal([]byte(trimmed), &arr); err == nil {
			return arr
		}
		return nil
	}
	if strings.HasPrefix(trimmed, "{") {
		var obj map[string]json.RawMessage
		if err := json.Unmarshal([]byte(trimmed), &obj); err != nil {
			return nil
		}
		// Prefer well-known keys, then fall back to the first array field.
		for _, key := range []string{"entities", "packages", "results", "callers", "callees", "implementations", "interfaces", "items"} {
			if raw, ok := obj[key]; ok {
				var arr []map[string]any
				if err := json.Unmarshal(raw, &arr); err == nil && len(arr) > 0 {
					return arr
				}
			}
		}
		for _, raw := range obj {
			var arr []map[string]any
			if err := json.Unmarshal(raw, &arr); err == nil && len(arr) > 0 {
				return arr
			}
		}
	}
	return nil
}

// rawToJSONString renders a tool-args value (typically a json.RawMessage carried on the
// tool_use event) back to a JSON string for re-parsing. Returns "" on failure.
func rawToJSONString(v any) string {
	switch val := v.(type) {
	case json.RawMessage:
		return string(val)
	case string:
		return val
	case []byte:
		return string(val)
	default:
		if b, err := json.Marshal(val); err == nil {
			return string(b)
		}
	}
	return ""
}

func firstString(m map[string]any, keys ...string) string {
	for _, k := range keys {
		if v, ok := m[k].(string); ok && v != "" {
			return v
		}
	}
	return ""
}

func firstInt(m map[string]any, keys ...string) int {
	for _, k := range keys {
		switch v := m[k].(type) {
		case float64:
			return int(v)
		case int:
			return v
		case int64:
			return int(v)
		}
	}
	return 0
}
