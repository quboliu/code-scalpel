package graph

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"google.golang.org/protobuf/proto"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/maptile"
	mapv1 "github.com/quboliu/code-scalpel/backend/proto/map/v1"
)

func setupMapAPI(t *testing.T) (*gin.Engine, uuid.UUID, uuid.UUID, *maptile.Store) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	db := newLayoutRebuildTestDB(t)
	if err := db.AutoMigrate(&models.GraphMapTile{}, &models.GraphMapManifest{}, &models.GraphMapVersion{}); err != nil {
		t.Fatalf("automigrate map models: %v", err)
	}
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	svc := NewService(NewGormRepository(db), config.GraphConfig{}).WithMapTileStore(maptile.NewStore(db))
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(ownerID))
	return router, projectID, ownerID, svc.mapTileStore
}

func seedMap(t *testing.T, store *maptile.Store, projectID uuid.UUID) {
	t.Helper()
	out := &maptile.BuildOutput{
		Manifest: &mapv1.MapManifest{
			LayoutVersion: "v1",
			Lods:          []int32{0, 1, 2},
			NodeCount:     5,
			LowClarity:    &mapv1.LowClarityLayer{Containers: &mapv1.ContainerColumns{Id: []string{"c0000"}}},
		},
		Tiles: []*mapv1.MapTile{
			{LayoutVersion: "v1", Lod: maptile.LODBlock, CellX: 0, CellY: 0, Cards: &mapv1.CardColumns{Id: []string{"f1"}}},
		},
	}
	if err := store.SaveBuild(context.Background(), projectID, out); err != nil {
		t.Fatalf("seed SaveBuild: %v", err)
	}
}

func TestMapManifestNotBuilt(t *testing.T) {
	router, projectID, _, _ := setupMapAPI(t)
	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/map/manifest", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 before build, got %d", rec.Code)
	}
}

func TestMapManifestServedWithETag(t *testing.T) {
	router, projectID, _, store := setupMapAPI(t)
	seedMap(t, store, projectID)

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/map/manifest", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("manifest status = %d", rec.Code)
	}
	if ct := rec.Header().Get("Content-Type"); ct != protobufContentType {
		t.Fatalf("content-type = %q", ct)
	}
	etag := rec.Header().Get("ETag")
	if etag == "" {
		t.Fatal("missing ETag")
	}
	m := &mapv1.MapManifest{}
	if err := proto.Unmarshal(rec.Body.Bytes(), m); err != nil {
		t.Fatalf("decode manifest: %v", err)
	}
	if m.GetLayoutVersion() != "v1" || m.GetNodeCount() != 5 {
		t.Fatalf("manifest payload mismatch: %v", m)
	}

	// If-None-Match → 304。
	req2 := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/map/manifest", nil)
	req2.Header.Set("If-None-Match", etag)
	rec2 := httptest.NewRecorder()
	router.ServeHTTP(rec2, req2)
	if rec2.Code != http.StatusNotModified {
		t.Fatalf("expected 304, got %d", rec2.Code)
	}
}

func TestMapTilesServed(t *testing.T) {
	router, projectID, _, store := setupMapAPI(t)
	seedMap(t, store, projectID)

	url := "/api/v1/projects/" + projectID.String() + "/graph/map/tiles?lod=2&cells=0_0,9_9"
	req := httptest.NewRequest(http.MethodGet, url, nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("tiles status = %d", rec.Code)
	}
	batch := &mapv1.MapTileBatch{}
	if err := proto.Unmarshal(rec.Body.Bytes(), batch); err != nil {
		t.Fatalf("decode batch: %v", err)
	}
	if len(batch.GetTiles()) != 1 {
		t.Fatalf("expected 1 tile (0_0 present, 9_9 missing), got %d", len(batch.GetTiles()))
	}
	if rec.Header().Get("ETag") == "" {
		t.Fatal("missing tile ETag")
	}
}

func TestMapTilesBadLod(t *testing.T) {
	router, projectID, _, store := setupMapAPI(t)
	seedMap(t, store, projectID)
	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/map/tiles?cells=0_0", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for missing lod, got %d", rec.Code)
	}
}

func TestMapManifestForbiddenForNonOwner(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db := newLayoutRebuildTestDB(t)
	if err := db.AutoMigrate(&models.GraphMapTile{}, &models.GraphMapManifest{}, &models.GraphMapVersion{}); err != nil {
		t.Fatalf("automigrate: %v", err)
	}
	projectID := uuid.New()
	ownerID := uuid.New()
	otherID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	svc := NewService(NewGormRepository(db), config.GraphConfig{}).WithMapTileStore(maptile.NewStore(db))
	seedMap(t, svc.mapTileStore, projectID)
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(otherID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/map/manifest", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for non-owner, got %d", rec.Code)
	}
}
