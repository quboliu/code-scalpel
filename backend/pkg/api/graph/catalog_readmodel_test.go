package graph

import (
	"context"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestCatalogMethodsUseInjectedCatalogReader(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	entitiesKey := memstore.CatalogEntitiesKey{
		ProjectID:  projectID.String(),
		EntityType: "Function",
		Page:       1,
		PageSize:   20,
		Search:     "run",
	}
	relationsKey := memstore.CatalogRelationKey(projectID.String(), "element-1")
	reader := &memstore.CatalogFake{
		Summaries: map[string][]query.CatalogTypeCount{
			projectID.String(): {
				{Type: "Function", Count: 2},
				{Type: "File", Count: 1},
			},
		},
		Entities: map[memstore.CatalogEntitiesKey][]query.CatalogEntity{
			entitiesKey: {
				{
					ElementID:     "element-1",
					Name:          "Run",
					QualifiedName: "pkg.Run",
					File:          "pkg/run.go",
					StartLine:     10,
					EndLine:       20,
					Properties:    map[string]any{"complexity": 3},
				},
			},
		},
		EntityTotals: map[memstore.CatalogEntitiesKey]int{entitiesKey: 1},
		Relations: map[string]memstore.EntityRelationsValue{
			relationsKey: {
				Entity: &query.CatalogEntityDetail{
					ElementID:     "element-1",
					Name:          "Run",
					QualifiedName: "pkg.Run",
					Type:          "Function",
					File:          "pkg/run.go",
					StartLine:     10,
					EndLine:       20,
				},
				Relations: []query.EntityRelation{{
					Direction:       "outgoing",
					RelationType:    "CALLS",
					TargetElementID: "element-2",
					TargetName:      "Next",
					TargetType:      "Function",
					TargetFile:      "pkg/next.go",
				}},
			},
		},
		Limits: map[string]int{},
	}
	svc := NewService(NewGormRepository(db), config.GraphConfig{}).WithReadModel(serviceTestReadModel{catalog: reader})

	summary, err := svc.GetCatalogSummary(context.Background(), projectID, ownerID)
	if err != nil {
		t.Fatalf("GetCatalogSummary returned error: %v", err)
	}
	if summary.Total != 3 || len(summary.Counts) != 2 || summary.Counts[0].Type != "Function" {
		t.Fatalf("summary = %#v, want injected counts", summary)
	}

	entities, err := svc.GetCatalogEntities(context.Background(), projectID, ownerID, "Function", 0, 999, "run")
	if err != nil {
		t.Fatalf("GetCatalogEntities returned error: %v", err)
	}
	if entities.Page != 1 || entities.PageSize != 20 || entities.Total != 1 {
		t.Fatalf("entities page metadata = %#v, want normalized page 1 page_size 20 total 1", entities)
	}
	if len(entities.Items) != 1 || entities.Items[0].ElementID != "element-1" || entities.Items[0].Properties["complexity"] != 3 {
		t.Fatalf("entities items = %#v, want injected entity", entities.Items)
	}

	relations, err := svc.GetEntityRelations(context.Background(), projectID, ownerID, "element-1")
	if err != nil {
		t.Fatalf("GetEntityRelations returned error: %v", err)
	}
	if relations.Entity.ElementID != "element-1" || len(relations.Relations) != 1 || relations.Relations[0].RelationType != "CALLS" {
		t.Fatalf("relations = %#v, want injected entity relation", relations)
	}
	if reader.Limits[relationsKey] != 100 {
		t.Fatalf("relation limit = %d, want 100", reader.Limits[relationsKey])
	}
}

func TestCatalogEntitiesRejectsUnsupportedEntityType(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	svc := NewService(NewGormRepository(db), config.GraphConfig{})

	_, err := svc.GetCatalogEntities(context.Background(), projectID, ownerID, "Entity", 1, 20, "")
	if err == nil {
		t.Fatal("GetCatalogEntities returned nil error, want unsupported entity type")
	}
	if !strings.Contains(err.Error(), "unsupported entity type: Entity") {
		t.Fatalf("GetCatalogEntities error = %v, want unsupported entity type", err)
	}
}
