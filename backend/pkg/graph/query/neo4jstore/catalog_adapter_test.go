package neo4jstore

import (
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestMapCatalogTypeCountsPreservesFields(t *testing.T) {
	got := mapCatalogTypeCounts([]neo4jclient.CatalogTypeCount{{Type: "Function", Count: 3}})

	if len(got) != 1 || got[0].Type != "Function" || got[0].Count != 3 {
		t.Fatalf("counts = %#v, want mapped count", got)
	}
}

func TestMapCatalogEntitiesPreservesFields(t *testing.T) {
	props := map[string]any{"complexity": 4}
	got := mapCatalogEntities([]neo4jclient.CatalogEntity{{
		ElementID:     "e1",
		Name:          "Run",
		QualifiedName: "pkg.Run",
		File:          "pkg/run.go",
		StartLine:     10,
		EndLine:       20,
		Properties:    props,
	}})

	if len(got) != 1 {
		t.Fatalf("entities len=%d, want 1", len(got))
	}
	entity := got[0]
	if entity.ElementID != "e1" || entity.Name != "Run" || entity.QualifiedName != "pkg.Run" ||
		entity.File != "pkg/run.go" || entity.StartLine != 10 || entity.EndLine != 20 ||
		entity.Properties["complexity"] != 4 {
		t.Fatalf("entity = %+v, want all fields preserved", entity)
	}
}

func TestMapCatalogEntityDetailPreservesFields(t *testing.T) {
	props := map[string]any{"loc": 11}
	got := mapCatalogEntityDetail(&neo4jclient.CatalogEntityDetail{
		ElementID:     "e1",
		Name:          "Run",
		QualifiedName: "pkg.Run",
		Type:          "Function",
		File:          "pkg/run.go",
		StartLine:     10,
		EndLine:       20,
		Properties:    props,
	})

	if got == nil {
		t.Fatal("entity detail is nil, want mapped entity")
	}
	if got.ElementID != "e1" || got.Name != "Run" || got.QualifiedName != "pkg.Run" ||
		got.Type != "Function" || got.File != "pkg/run.go" ||
		got.StartLine != 10 || got.EndLine != 20 || got.Properties["loc"] != 11 {
		t.Fatalf("entity detail = %+v, want all fields preserved", got)
	}
}

func TestMapEntityRelationsPreservesFields(t *testing.T) {
	got := mapEntityRelations([]neo4jclient.EntityRelation{{
		Direction:           "outgoing",
		RelationType:        "CALLS",
		TargetElementID:     "e2",
		TargetName:          "Next",
		TargetQualifiedName: "pkg.Next",
		TargetType:          "Function",
		TargetFile:          "pkg/next.go",
	}})

	if len(got) != 1 {
		t.Fatalf("relations len=%d, want 1", len(got))
	}
	relation := got[0]
	if relation.Direction != "outgoing" || relation.RelationType != "CALLS" ||
		relation.TargetElementID != "e2" || relation.TargetName != "Next" ||
		relation.TargetQualifiedName != "pkg.Next" || relation.TargetType != "Function" ||
		relation.TargetFile != "pkg/next.go" {
		t.Fatalf("relation = %+v, want all fields preserved", relation)
	}
}
