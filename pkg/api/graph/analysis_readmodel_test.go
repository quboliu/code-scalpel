package graph

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestAnalysisListPackagesUsesInjectedReader(t *testing.T) {
	gin.SetMode(gin.TestMode)

	projectID := uuid.New()
	userID := uuid.New()
	var gotProjectID string
	var gotFilter string
	reader := &memstore.AnalysisFake{
		ListPackagesFunc: func(_ context.Context, projectID, filter string) ([]neo4jclient.PackageSummary, error) {
			gotProjectID = projectID
			gotFilter = filter
			return []neo4jclient.PackageSummary{{
				Path:          "pkg/api",
				Name:          "api",
				FileCount:     2,
				TypeCount:     3,
				FunctionCount: 5,
			}}, nil
		},
	}
	svc := NewService(nil, nil, config.GraphConfig{}).WithReadModel(serviceTestReadModel{analysis: reader})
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
	var got []neo4jclient.PackageSummary
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if len(got) != 1 || got[0].Path != "pkg/api" || got[0].FunctionCount != 5 {
		t.Fatalf("packages response = %#v, want injected package", got)
	}
}

func TestAnalysisRouteReturnsUnavailableWhenReaderMissing(t *testing.T) {
	gin.SetMode(gin.TestMode)

	projectID := uuid.New()
	userID := uuid.New()
	handler := NewHandler(NewService(nil, nil, config.GraphConfig{}))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(userID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/analysis/packages", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusServiceUnavailable, rec.Body.String())
	}
}
