package agent

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
)

func TestAgentConfigVisionEndpointAndGetPayload(t *testing.T) {
	gin.SetMode(gin.TestMode)
	store := newRuntimeConfigHandlerTestStore(t)
	userID := uuid.New()

	router := gin.New()
	handler := NewHandler(nil).WithRuntimeConfig(store)
	handler.RegisterRoutes(router.Group("/api/v1"), func(c *gin.Context) {
		c.Set(middleware.ContextKeyUserID, userID)
		c.Next()
	})

	rawKey := "sk-live-vision-secret"
	body := `{"provider":"siliconflow","model":"Qwen/Qwen3-VL-8B-Instruct","base_url":"https://api.siliconflow.cn/v1","api_key":"` + rawKey + `","enabled":true}`
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPut, "/api/v1/agent/config/vision", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("PUT status = %d body=%s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), rawKey) {
		t.Fatalf("PUT response leaked raw API key: %s", rec.Body.String())
	}

	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/api/v1/agent/config", nil)
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET status = %d body=%s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), rawKey) {
		t.Fatalf("GET response leaked raw API key: %s", rec.Body.String())
	}

	var got struct {
		Vision          runtimeconfig.PublicVisionSettings `json:"vision"`
		VisionAvailable bool                               `json:"vision_available"`
		VisionSource    string                             `json:"vision_source"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode GET: %v", err)
	}
	if got.Vision.Provider != "siliconflow" ||
		got.Vision.Model != "Qwen/Qwen3-VL-8B-Instruct" ||
		!got.Vision.Enabled ||
		!got.Vision.Configured ||
		got.Vision.APIKeyMasked == "" {
		t.Fatalf("unexpected vision payload: %+v", got.Vision)
	}
	if !got.VisionAvailable || got.VisionSource != "vision_aux" {
		t.Fatalf("vision availability = %v/%q, want true/vision_aux", got.VisionAvailable, got.VisionSource)
	}
}

// drawio 布局模式（ir_graphviz）概念已按用户裁决整体铲除：配置端点不复存在，
// GET /agent/config 载荷不得再暴露 diagram 段。此测试防止该概念复活。
func TestAgentConfigDiagramConceptRemoved(t *testing.T) {
	gin.SetMode(gin.TestMode)
	store := newRuntimeConfigHandlerTestStore(t)
	userID := uuid.New()

	router := gin.New()
	handler := NewHandler(nil).WithRuntimeConfig(store)
	handler.RegisterRoutes(router.Group("/api/v1"), func(c *gin.Context) {
		c.Set(middleware.ContextKeyUserID, userID)
		c.Next()
	})

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPut, "/api/v1/agent/config/diagram", strings.NewReader(`{"drawio_layout_mode":"ir_graphviz"}`))
	req.Header.Set("Content-Type", "application/json")
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("PUT /agent/config/diagram status = %d, want 404 (endpoint removed)", rec.Code)
	}

	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/api/v1/agent/config", nil)
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET status = %d body=%s", rec.Code, rec.Body.String())
	}
	var payload map[string]json.RawMessage
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatalf("decode GET: %v", err)
	}
	if _, exists := payload["diagram"]; exists {
		t.Fatalf("GET /agent/config still exposes a diagram section: %s", rec.Body.String())
	}
}

func newRuntimeConfigHandlerTestStore(t *testing.T) *runtimeconfig.Store {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	if err := db.AutoMigrate(&models.RuntimeConfig{}); err != nil {
		t.Fatalf("migrate runtime_configs: %v", err)
	}
	return runtimeconfig.NewStore(db, &config.Config{})
}
