package graph

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestAnalysisListPackagesUsesInjectedReader(t *testing.T) {
	gin.SetMode(gin.TestMode)

	projectID := uuid.New()
	userID := uuid.New()
	var gotProjectID string
	var gotFilter string
	reader := &memstore.NavigationFake{
		ListPackagesFunc: func(_ context.Context, projectID, filter string) ([]query.PackageSummary, error) {
			gotProjectID = projectID
			gotFilter = filter
			return []query.PackageSummary{{
				Path:          "pkg/api",
				Name:          "api",
				FileCount:     2,
				TypeCount:     3,
				FunctionCount: 5,
			}}, nil
		},
	}
	svc := NewService(nil, config.GraphConfig{}).WithReadModel(serviceTestReadModel{navigation: reader})
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(userID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/analysis/packages?filter=api", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if gotProjectID != projectID.String() || gotFilter != "api" {
		t.Fatalf("reader args project=%q filter=%q, want project=%q filter=api", gotProjectID, gotFilter, projectID.String())
	}
	var got []query.PackageSummary
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if len(got) != 1 || got[0].Path != "pkg/api" || got[0].FunctionCount != 5 {
		t.Fatalf("packages response = %#v, want injected package", got)
	}
}

func TestAnalysisFileDeclarationsReturnsStableIDs(t *testing.T) {
	gin.SetMode(gin.TestMode)

	projectID := uuid.New()
	userID := uuid.New()
	filePath := "pkg/api/server.go"
	reader := &memstore.NavigationFake{
		FileDeclarationsFunc: func(_ context.Context, projectID, gotFilePath string) ([]query.EntitySummary, error) {
			if gotFilePath != filePath {
				t.Fatalf("file path = %q, want %q", gotFilePath, filePath)
			}
			return []query.EntitySummary{{
				ID:            "function:pkg_api_server.Serve_abcd",
				Name:          "Serve",
				Kind:          "Function",
				QualifiedName: "pkg/api/server.Serve",
				File:          gotFilePath,
				StartLine:     42,
			}}, nil
		},
	}
	svc := NewService(nil, config.GraphConfig{}).WithReadModel(serviceTestReadModel{navigation: reader})
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(userID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/analysis/file-declarations?file=pkg/api/server.go", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if len(reader.FileDeclarationsCalls) != 1 || reader.FileDeclarationsCalls[0].ProjectID != projectID.String() ||
		reader.FileDeclarationsCalls[0].FilePath != filePath {
		t.Fatalf("file declaration calls = %#v, want project/file forwarding", reader.FileDeclarationsCalls)
	}
	var got []query.EntitySummary
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if len(got) != 1 || got[0].ID != "function:pkg_api_server.Serve_abcd" || got[0].StartLine != 42 {
		t.Fatalf("file declarations response = %#v, want stable id declaration", got)
	}
}

func TestAnalysisPackageImportsUsesInjectedDependencyReader(t *testing.T) {
	gin.SetMode(gin.TestMode)

	projectID := uuid.New()
	userID := uuid.New()
	var gotProjectID string
	var gotPackage string
	var gotDirection string
	reader := &memstore.DependencyFake{
		PackageImportsFunc: func(_ context.Context, projectID, packagePath, direction string) (*query.ImportRelations, error) {
			gotProjectID = projectID
			gotPackage = packagePath
			gotDirection = direction
			return &query.ImportRelations{
				Imports: []query.ImportEntry{{Path: "pkg/db", Alias: "db"}},
			}, nil
		},
	}
	svc := NewService(nil, config.GraphConfig{}).WithReadModel(serviceTestReadModel{dependency: reader})
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(userID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/analysis/imports?package=pkg/api&direction=outgoing", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if gotProjectID != projectID.String() || gotPackage != "pkg/api" || gotDirection != "outgoing" {
		t.Fatalf("reader args project=%q package=%q direction=%q, want project=%q package=pkg/api direction=outgoing", gotProjectID, gotPackage, gotDirection, projectID.String())
	}
	var got query.ImportRelations
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if len(got.Imports) != 1 || got.Imports[0].Path != "pkg/db" || got.Imports[0].Alias != "db" {
		t.Fatalf("imports response = %#v, want injected imports", got)
	}
}

func TestAnalysisCallersUsesInjectedCallGraphReader(t *testing.T) {
	gin.SetMode(gin.TestMode)

	projectID := uuid.New()
	userID := uuid.New()
	var gotProjectID string
	var gotFunctionID string
	var gotMaxDepth int
	reader := &memstore.CallGraphFake{
		CallersFunc: func(_ context.Context, projectID, functionID string, maxDepth int) ([]query.CallerInfo, error) {
			gotProjectID = projectID
			gotFunctionID = functionID
			gotMaxDepth = maxDepth
			return []query.CallerInfo{{
				ID:        "fn:caller",
				Name:      "caller",
				Kind:      "function",
				File:      "pkg/api/handler.go",
				StartLine: 12,
				Depth:     maxDepth,
			}}, nil
		},
	}
	svc := NewService(nil, config.GraphConfig{}).WithReadModel(serviceTestReadModel{callGraph: reader})
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(userID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/analysis/callers?function_id=fn-target&max_depth=4", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if gotProjectID != projectID.String() || gotFunctionID != "fn-target" || gotMaxDepth != 4 {
		t.Fatalf("reader args project=%q function=%q depth=%d, want project=%q function=fn-target depth=4", gotProjectID, gotFunctionID, gotMaxDepth, projectID.String())
	}
	var got []query.CallerInfo
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if len(got) != 1 || got[0].ID != "fn:caller" || got[0].Depth != 4 {
		t.Fatalf("callers response = %#v, want injected caller", got)
	}
}

func TestAnalysisImpactUsesInjectedEntityRelationReader(t *testing.T) {
	gin.SetMode(gin.TestMode)

	projectID := uuid.New()
	userID := uuid.New()
	var gotProjectID string
	var gotEntityID string
	var gotMaxDepth int
	reader := &memstore.EntityRelationFake{
		ImpactFunc: func(_ context.Context, projectID, entityID string, maxDepth int) (*query.ImpactReport, error) {
			gotProjectID = projectID
			gotEntityID = entityID
			gotMaxDepth = maxDepth
			return &query.ImpactReport{
				DirectCallers:     []query.EntitySummary{{ID: "fn:caller", Name: entityID}},
				TransitiveCallers: []query.CallerInfo{{ID: "fn:root", Depth: maxDepth}},
				AffectedPackages:  []string{"pkg/api"},
			}, nil
		},
	}
	svc := NewService(nil, config.GraphConfig{}).WithReadModel(serviceTestReadModel{relations: reader})
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(userID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/analysis/impact?entity_id=svc.Handler&max_depth=4", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if gotProjectID != projectID.String() || gotEntityID != "svc.Handler" || gotMaxDepth != 4 {
		t.Fatalf("reader args project=%q entity=%q depth=%d, want project=%q entity=svc.Handler depth=4", gotProjectID, gotEntityID, gotMaxDepth, projectID.String())
	}
	var got query.ImpactReport
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if len(got.DirectCallers) != 1 || got.DirectCallers[0].Name != "svc.Handler" ||
		len(got.TransitiveCallers) != 1 || got.TransitiveCallers[0].Depth != 4 {
		t.Fatalf("impact response = %#v, want injected impact", got)
	}
}

func TestAnalysisComplexityUsesInjectedQualityReader(t *testing.T) {
	gin.SetMode(gin.TestMode)

	projectID := uuid.New()
	userID := uuid.New()
	var gotProjectID string
	var gotMinComplexity int
	var gotLimit int
	reader := &memstore.QualityFake{
		ComplexityReportFunc: func(_ context.Context, projectID string, minComplexity, limit int) ([]query.HotspotEntry, error) {
			gotProjectID = projectID
			gotMinComplexity = minComplexity
			gotLimit = limit
			return []query.HotspotEntry{{
				ID:        "fn:complex",
				Name:      "Serve",
				File:      "pkg/api/handler.go",
				StartLine: 42,
				Count:     minComplexity + limit,
			}}, nil
		},
	}
	svc := NewService(nil, config.GraphConfig{}).WithReadModel(serviceTestReadModel{quality: reader})
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(userID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/analysis/complexity?min_complexity=7&limit=11", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if gotProjectID != projectID.String() || gotMinComplexity != 7 || gotLimit != 11 {
		t.Fatalf("reader args project=%q min=%d limit=%d, want project=%q min=7 limit=11", gotProjectID, gotMinComplexity, gotLimit, projectID.String())
	}
	var got []query.HotspotEntry
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if len(got) != 1 || got[0].ID != "fn:complex" || got[0].Count != 18 {
		t.Fatalf("complexity response = %#v, want injected complexity entry", got)
	}
}

func TestAnalysisListSnapshotsUsesInjectedSnapshotReader(t *testing.T) {
	gin.SetMode(gin.TestMode)

	projectID := uuid.New()
	userID := uuid.New()
	createdAt := time.Unix(123, 0).UTC()
	reader := &memstore.SnapshotFake{
		ListSnapshotsFunc: func(_ context.Context, projectID string) ([]query.Snapshot, error) {
			return []query.Snapshot{{
				ID:        "snap-1",
				ProjectID: projectID,
				Version:   7,
				CreatedAt: createdAt,
				Status:    "active",
			}}, nil
		},
	}
	svc := NewService(nil, config.GraphConfig{}).WithReadModel(serviceTestReadModel{snapshot: reader})
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(userID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/analysis/snapshots", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if len(reader.ListSnapshotsCalls) != 1 || reader.ListSnapshotsCalls[0].ProjectID != projectID.String() {
		t.Fatalf("ListSnapshotsCalls = %#v, want project=%q", reader.ListSnapshotsCalls, projectID.String())
	}
	var got []query.Snapshot
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if len(got) != 1 || got[0].ID != "snap-1" || got[0].Version != 7 {
		t.Fatalf("snapshots response = %#v, want injected snapshot", got)
	}
}

func TestAnalysisSnapshotDiffUsesInjectedSnapshotReader(t *testing.T) {
	gin.SetMode(gin.TestMode)

	projectID := uuid.New()
	userID := uuid.New()
	wantProjectID := projectID.String()
	older := time.Unix(100, 0).UTC()
	newer := time.Unix(200, 0).UTC()
	reader := &memstore.SnapshotFake{
		ListSnapshotsFunc: func(_ context.Context, projectID string) ([]query.Snapshot, error) {
			return []query.Snapshot{
				{ID: "new", ProjectID: projectID, Version: 2, CreatedAt: newer, Status: "active"},
				{ID: "old", ProjectID: projectID, Version: 1, CreatedAt: older, Status: "active"},
			}, nil
		},
		SnapshotDiffFunc: func(_ context.Context, projectID string, oldTime, newTime time.Time) (*query.SnapshotDiff, error) {
			if projectID != wantProjectID {
				t.Fatalf("project=%q, want %q", projectID, wantProjectID)
			}
			if !oldTime.Equal(older) || !newTime.Equal(newer) {
				t.Fatalf("diff times old=%s new=%s, want old=%s new=%s", oldTime, newTime, older, newer)
			}
			return &query.SnapshotDiff{
				Added: []query.SnapshotDiffEntry{{EntityID: "fn:new", Name: "NewFunc"}},
			}, nil
		},
	}
	svc := NewService(nil, config.GraphConfig{}).WithReadModel(serviceTestReadModel{snapshot: reader})
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(userID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/analysis/snapshots/diff?from=new&to=old", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if len(reader.SnapshotDiffCalls) != 1 || reader.SnapshotDiffCalls[0].ProjectID != projectID.String() ||
		!reader.SnapshotDiffCalls[0].OldTime.Equal(older) || !reader.SnapshotDiffCalls[0].NewTime.Equal(newer) {
		t.Fatalf("SnapshotDiffCalls = %#v, want ordered diff call", reader.SnapshotDiffCalls)
	}
	var got query.SnapshotDiff
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if got.OldSnapshotID != "new" || got.NewSnapshotID != "old" || len(got.Added) != 1 || got.Added[0].EntityID != "fn:new" {
		t.Fatalf("snapshot diff response = %#v, want injected diff with request ids", got)
	}
}

func TestAnalysisRouteReturnsUnavailableWhenReaderMissing(t *testing.T) {
	gin.SetMode(gin.TestMode)

	projectID := uuid.New()
	userID := uuid.New()
	handler := NewHandler(NewService(nil, config.GraphConfig{}))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(userID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/analysis/packages", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusServiceUnavailable, rec.Body.String())
	}
}
