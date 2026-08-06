package graph

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestGetMapEntityInsightCreatesFallbackAndCaches(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	if err := db.AutoMigrate(&models.GraphMapEntityInsight{}); err != nil {
		t.Fatalf("automigrate insight: %v", err)
	}
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	svc := NewService(NewGormRepository(db), config.GraphConfig{})
	req := GraphMapInsightRequest{
		Kind:  "symbol",
		Key:   "sym-1",
		Title: "Handle",
		Context: json.RawMessage(`{
			"summary":"符号位于 main.go，负责处理请求。",
			"facts":["类型：Function","文件：main.go"],
			"relations":[{"from":"Handle","to":"Serve","type":"CALLS","direction":"out"}]
		}`),
	}

	first, err := svc.GetMapEntityInsight(context.Background(), projectID, ownerID, req)
	if err != nil {
		t.Fatalf("first insight: %v", err)
	}
	if first.Cached {
		t.Fatal("first response should not be cached")
	}
	if first.Source != "fallback" {
		t.Fatalf("source = %q, want fallback", first.Source)
	}
	if !strings.Contains(first.Answer, "Handle --CALLS--> Serve") {
		t.Fatalf("fallback answer missing relation: %s", first.Answer)
	}

	second, err := svc.GetMapEntityInsight(context.Background(), projectID, ownerID, req)
	if err != nil {
		t.Fatalf("second insight: %v", err)
	}
	if !second.Cached {
		t.Fatal("second response should be cached")
	}
	if second.ContextHash != first.ContextHash {
		t.Fatalf("context hash changed: %q != %q", second.ContextHash, first.ContextHash)
	}

	var count int64
	if err := db.Model(&models.GraphMapEntityInsight{}).Count(&count).Error; err != nil {
		t.Fatalf("count rows: %v", err)
	}
	if count != 1 {
		t.Fatalf("rows = %d, want 1", count)
	}
}

func TestGetMapEntityInsightRejectsLargeContext(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	if err := db.AutoMigrate(&models.GraphMapEntityInsight{}); err != nil {
		t.Fatalf("automigrate insight: %v", err)
	}
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	svc := NewService(NewGormRepository(db), config.GraphConfig{})
	_, err := svc.GetMapEntityInsight(context.Background(), projectID, ownerID, GraphMapInsightRequest{
		Kind:    "file",
		Key:     "main.go",
		Context: json.RawMessage(`{"blob":"` + strings.Repeat("x", maxGraphMapInsightContextBytes) + `"}`),
	})
	if err != ErrGraphMapInsightContextTooLarge {
		t.Fatalf("err = %v, want context too large", err)
	}
}

func TestMapEntityInsightHandler(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db := newLayoutRebuildTestDB(t)
	if err := db.AutoMigrate(&models.GraphMapEntityInsight{}); err != nil {
		t.Fatalf("automigrate insight: %v", err)
	}
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	handler := NewHandler(NewService(NewGormRepository(db), config.GraphConfig{}))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(ownerID))

	body := []byte(`{"kind":"package","key":"pkg/api/graph","title":"graph","context":{"summary":"包内有 3 个文件"}}`)
	req := httptest.NewRequest(http.MethodPost, "/api/v1/projects/"+projectID.String()+"/graph/map/insight", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body=%s", rec.Code, rec.Body.String())
	}
	var resp GraphMapInsightResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if resp.Kind != "package" || resp.Key != "pkg/api/graph" || resp.ContextHash == "" {
		t.Fatalf("unexpected response: %+v", resp)
	}
}
