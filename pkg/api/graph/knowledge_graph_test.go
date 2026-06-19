package graph

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

func TestGetCardsUaKnowledgeGraphReturnsNoContentWhenProducerIsNotReady(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	handler := NewHandler(NewService(db, nil, config.GraphConfig{}))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(ownerID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/knowledge", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusNoContent, rec.Body.String())
	}
	if rec.Body.Len() != 0 {
		t.Fatalf("body len = %d, want 0", rec.Body.Len())
	}
}

func TestGetCardsUaKnowledgeGraphKeepsProjectAuthorization(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	otherID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	handler := NewHandler(NewService(db, nil, config.GraphConfig{}))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(otherID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/knowledge", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusForbidden, rec.Body.String())
	}
}
