package graph

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestGetMapGeoJSONUsesInjectedMapGeoReader(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	svc := NewService(NewGormRepository(db), config.GraphConfig{}).WithReadModel(serviceTestReadModel{
		mapGeo: &memstore.MapGeoFake{
			Versions: map[string]string{projectID.String(): "layout-v1"},
			Facts: map[string]query.MapGeoFacts{
				projectID.String(): {Layout: fixtureLayoutResult()},
			},
		},
	})

	body, version, err := svc.GetMapGeoJSON(context.Background(), projectID, ownerID)
	if err != nil {
		t.Fatalf("GetMapGeoJSON: %v", err)
	}
	if version != "layout-v1" {
		t.Fatalf("version = %q, want layout-v1", version)
	}
	if len(body) == 0 {
		t.Fatal("body is empty")
	}
	var fc geoFeatureCollection
	if err := json.Unmarshal(body, &fc); err != nil {
		t.Fatalf("unmarshal geojson: %v", err)
	}
	if fc.Type != "FeatureCollection" {
		t.Fatalf("type = %q, want FeatureCollection", fc.Type)
	}
}
