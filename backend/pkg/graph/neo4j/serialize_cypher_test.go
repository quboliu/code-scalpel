package neo4j

import (
	"testing"

	driver "github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

// TestSerializeCypherValueNodeCarriesElementID locks the node serialization shape: the
// neo4j element id is emitted as _elementId (alongside _labels and the domain props), so QA
// panels can build a graph node whose id lives in the elementId space used by
// GetSubgraphByEntityIDs and by relationship start/end ids.
func TestSerializeCypherValueNodeCarriesElementID(t *testing.T) {
	node := driver.Node{
		ElementId: "4:proj:1",
		Labels:    []string{"Entity", "Function"},
		Props:     map[string]any{"id": "fn-a", "name": "DoWork", "qualified_name": "pkg.DoWork"},
	}

	out, ok := serializeCypherValue(node).(map[string]any)
	if !ok {
		t.Fatalf("expected node to serialize to map, got %T", serializeCypherValue(node))
	}
	if out["_elementId"] != "4:proj:1" {
		t.Fatalf("node _elementId missing/wrong: %+v", out)
	}
	if _, hasLabels := out["_labels"]; !hasLabels {
		t.Fatalf("node _labels missing: %+v", out)
	}
	// Domain props preserved for the cypher table.
	if out["id"] != "fn-a" || out["name"] != "DoWork" {
		t.Fatalf("node domain props not preserved: %+v", out)
	}
}

// TestSerializeCypherValueRelationshipCarriesEndpoints is the load-bearing regression for the
// edges=null bug: a relationship must serialize with its start/end node element ids and type,
// so a cypher row returning a relationship object reconstructs into a graph edge.
func TestSerializeCypherValueRelationshipCarriesEndpoints(t *testing.T) {
	rel := driver.Relationship{
		ElementId:      "5:proj:9",
		StartElementId: "4:proj:1",
		EndElementId:   "4:proj:2",
		Type:           "CALLS",
		Props:          map[string]any{"weight": int64(3)},
	}

	out, ok := serializeCypherValue(rel).(map[string]any)
	if !ok {
		t.Fatalf("expected relationship to serialize to map, got %T", serializeCypherValue(rel))
	}
	if out["_type"] != "CALLS" {
		t.Fatalf("relationship _type wrong: %+v", out)
	}
	if out["_startElementId"] != "4:proj:1" {
		t.Fatalf("relationship _startElementId missing/wrong (edges would stay null): %+v", out)
	}
	if out["_endElementId"] != "4:proj:2" {
		t.Fatalf("relationship _endElementId missing/wrong (edges would stay null): %+v", out)
	}
	if out["_elementId"] != "5:proj:9" {
		t.Fatalf("relationship _elementId missing/wrong: %+v", out)
	}
	props, ok := out["_props"].(map[string]any)
	if !ok || props["weight"] != int64(3) {
		t.Fatalf("relationship _props not preserved: %+v", out)
	}
}
