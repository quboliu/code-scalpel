package memstore

import (
	"context"
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestCatalogFakeReturnsProjectScopedSummary(t *testing.T) {
	fake := &CatalogFake{
		Summaries: map[string][]neo4jclient.CatalogTypeCount{
			"p1": {{Type: "File", Count: 2}},
		},
	}

	got, err := fake.CatalogSummary(context.Background(), "p1")
	if err != nil {
		t.Fatalf("CatalogSummary returned error: %v", err)
	}
	if len(got) != 1 || got[0].Type != "File" || got[0].Count != 2 {
		t.Fatalf("CatalogSummary = %#v, want File count", got)
	}
}

func TestCatalogFakeReturnsPageScopedEntities(t *testing.T) {
	key := CatalogEntitiesKey{ProjectID: "p1", EntityType: "Function", Page: 2, PageSize: 10, Search: "run"}
	fake := &CatalogFake{
		Entities: map[CatalogEntitiesKey][]neo4jclient.CatalogEntity{
			key: {{ElementID: "e1", Name: "Run"}},
		},
		EntityTotals: map[CatalogEntitiesKey]int{key: 11},
	}

	items, total, err := fake.CatalogEntities(context.Background(), "p1", "Function", 2, 10, "run")
	if err != nil {
		t.Fatalf("CatalogEntities returned error: %v", err)
	}
	if total != 11 || len(items) != 1 || items[0].ElementID != "e1" {
		t.Fatalf("CatalogEntities items=%#v total=%d, want seeded page", items, total)
	}
}

func TestCatalogFakeReturnsEntityRelationsAndRecordsLimit(t *testing.T) {
	key := CatalogRelationKey("p1", "e1")
	entity := &neo4jclient.CatalogEntityDetail{ElementID: "e1", Name: "Run", Type: "Function"}
	fake := &CatalogFake{
		Relations: map[string]EntityRelationsValue{
			key: {
				Entity:    entity,
				Relations: []neo4jclient.EntityRelation{{Direction: "outgoing", RelationType: "CALLS"}},
			},
		},
		Limits: map[string]int{},
	}

	gotEntity, relations, err := fake.EntityRelations(context.Background(), "p1", "e1", 100)
	if err != nil {
		t.Fatalf("EntityRelations returned error: %v", err)
	}
	if gotEntity != entity || len(relations) != 1 || relations[0].RelationType != "CALLS" {
		t.Fatalf("EntityRelations entity=%#v relations=%#v, want seeded data", gotEntity, relations)
	}
	if fake.Limits[key] != 100 {
		t.Fatalf("limit = %d, want 100", fake.Limits[key])
	}
}
