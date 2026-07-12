package agent

import (
	"context"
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

// stubAdmin 是一个可控的 authz.AdminChecker：allow 决定它认不认这个用户是管理员。
type stubAdmin struct{ allow bool }

func (s stubAdmin) IsAdmin(context.Context, uuid.UUID) bool { return s.allow }

func TestAgentConfigVisionEndpointAndGetPayload(t *testing.T) {
	gin.SetMode(gin.TestMode)
	store := newRuntimeConfigHandlerTestStore(t)
	userID := uuid.New()

	router := gin.New()
	// R9（task 202607120521）：写全局 runtime_configs（含 LLM API key）现在需要平台管理员。
	handler := NewHandler(nil).WithRuntimeConfig(store).WithAdminChecker(stubAdmin{allow: true})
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

// TestPlatformConfigWrites_RequireAdmin 是 R9 的回归钉子（task 202607120521）。
//
// R9 是**授权路由门**发现的洞，第五版架构评审未报——手工五路扫描漏了它。
//
// 这 6 条端点变更的是**进程全局**的 agent 状态，影响全平台所有用户，而它们此前只挂了
// authMiddleware：**任何注册用户都能打**。其中 /agent/config/generation 与 /vision 写的是
// 含 **LLM API key 与 base_url** 的全局 runtime_configs——攻击者把 base_url 指向自己的
// endpoint，就能截获全平台所有用户送进 LLM 的 prompt（也就是他们的源码与业务数据）。
//
// 注意本文件上面那个 happy-path 测试的请求体：它 PUT 了一个真实形状的 api_key。修复前，
// 一个刚注册五秒钟的账号就能发出那一模一样的请求。
func TestPlatformConfigWrites_RequireAdmin(t *testing.T) {
	gin.SetMode(gin.TestMode)

	privileged := []struct {
		method string
		path   string
		body   string
	}{
		{http.MethodPut, "/api/v1/agent/config/generation", `{"provider":"openai","api_key":"sk-attacker-controlled"}`},
		{http.MethodPut, "/api/v1/agent/config/embedding", `{"provider":"openai","api_key":"sk-attacker-controlled"}`},
		{http.MethodPut, "/api/v1/agent/config/vision", `{"provider":"openai","api_key":"sk-attacker-controlled"}`},
		{http.MethodPut, "/api/v1/agent/flags", `{"key":"any_flag","value":true}`},
		{http.MethodPut, "/api/v1/agent/provider-bindings", `{"chat":"attacker-provider"}`},
		{http.MethodPut, "/api/v1/agent/tool-routes", `{"some_tool":"attacker-provider"}`},
	}

	// —— 普通注册用户（非 admin）：全部必须 403。
	t.Run("非管理员一律拒绝", func(t *testing.T) {
		store := newRuntimeConfigHandlerTestStore(t)
		router := gin.New()
		NewHandler(nil).
			WithRuntimeConfig(store).
			WithAdminChecker(stubAdmin{allow: false}).
			RegisterRoutes(router.Group("/api/v1"), func(c *gin.Context) {
				c.Set(middleware.ContextKeyUserID, uuid.New()) // 一个普通的已登录用户
				c.Next()
			})

		for _, tc := range privileged {
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
			req.Header.Set("Content-Type", "application/json")
			router.ServeHTTP(rec, req)

			if rec.Code != http.StatusForbidden {
				t.Errorf("%s %s：普通用户必须被拒（403），实际 %d body=%s\n"+
					"这条端点改的是全平台配置——放行等于把平台交给任何一个注册者（R9）",
					tc.method, tc.path, rec.Code, rec.Body.String())
			}
		}
	})

	// —— admin 判定器**没接上**时：fail-closed，同样全部拒绝。
	// 宁可管理页面不可用，也不能因为漏接一个依赖就把平台配置敞开。
	t.Run("判定器未注入时 fail-closed", func(t *testing.T) {
		store := newRuntimeConfigHandlerTestStore(t)
		router := gin.New()
		NewHandler(nil).
			WithRuntimeConfig(store). // 故意不调 WithAdminChecker
			RegisterRoutes(router.Group("/api/v1"), func(c *gin.Context) {
				c.Set(middleware.ContextKeyUserID, uuid.New())
				c.Next()
			})

		for _, tc := range privileged {
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
			req.Header.Set("Content-Type", "application/json")
			router.ServeHTTP(rec, req)

			if rec.Code != http.StatusForbidden {
				t.Errorf("%s %s：admin 判定器未注入时必须 fail-closed 拒绝，实际 %d",
					tc.method, tc.path, rec.Code)
			}
		}
	})
}
