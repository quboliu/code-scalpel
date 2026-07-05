package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestCORS(t *testing.T) {
	gin.SetMode(gin.TestMode)

	tests := []struct {
		name            string
		config          CORSConfig
		method          string
		origin          string
		wantStatus      int
		wantAllowOrigin string
		wantMethods     string
		wantVary        string
	}{
		{
			name:            "default localhost allowed",
			config:          DefaultCORSConfig(),
			method:          http.MethodGet,
			origin:          "http://localhost:3000",
			wantStatus:      http.StatusOK,
			wantAllowOrigin: "http://localhost:3000",
			wantMethods:     "GET, POST, PUT, PATCH, DELETE, OPTIONS",
			wantVary:        "Origin",
		},
		{
			name: "normalized exact match allowed",
			config: CORSConfig{
				AllowOrigins: []string{"HTTP://LOCALHOST:3000/"},
				AllowMethods: []string{"GET"},
				AllowHeaders: []string{"Authorization"},
				MaxAge:       60,
			},
			method:          http.MethodGet,
			origin:          "http://localhost:3000",
			wantStatus:      http.StatusOK,
			wantAllowOrigin: "http://localhost:3000",
			wantMethods:     "GET",
			wantVary:        "Origin",
		},
		{
			name: "unlisted origin denied",
			config: CORSConfig{
				AllowOrigins: []string{"http://localhost:3000"},
				AllowMethods: []string{"GET"},
				AllowHeaders: []string{"Authorization"},
			},
			method:     http.MethodGet,
			origin:     "http://evil.example",
			wantStatus: http.StatusOK,
			wantVary:   "Origin",
		},
		{
			name: "wildcard emits static wildcard",
			config: CORSConfig{
				AllowOrigins: []string{"*"},
				AllowMethods: []string{"GET"},
				AllowHeaders: []string{"Authorization"},
				MaxAge:       60,
			},
			method:          http.MethodGet,
			origin:          "http://evil.example",
			wantStatus:      http.StatusOK,
			wantAllowOrigin: "*",
			wantMethods:     "GET",
			wantVary:        "Origin",
		},
		{
			// 来访侧规范化：请求 Origin 带大写与尾斜杠也应命中（与白名单侧对称）。
			name: "incoming origin normalized before match",
			config: CORSConfig{
				AllowOrigins: []string{"http://localhost:3000"},
				AllowMethods: []string{"GET"},
				AllowHeaders: []string{"Authorization"},
			},
			method:          http.MethodGet,
			origin:          "HTTP://LOCALHOST:3000/",
			wantStatus:      http.StatusOK,
			wantAllowOrigin: "http://localhost:3000",
			wantMethods:     "GET",
			wantVary:        "Origin",
		},
		{
			// 沙箱页发出的 Origin: null 不在白名单即拒（不输出跨域头）。
			name: "null origin denied",
			config: CORSConfig{
				AllowOrigins: []string{"http://localhost:3000"},
				AllowMethods: []string{"GET"},
				AllowHeaders: []string{"Authorization"},
			},
			method:     http.MethodGet,
			origin:     "null",
			wantStatus: http.StatusOK,
			wantVary:   "Origin",
		},
		{
			name: "preflight returns no content",
			config: CORSConfig{
				AllowOrigins: []string{"http://localhost:3000"},
				AllowMethods: []string{"GET", "POST"},
				AllowHeaders: []string{"Authorization"},
				MaxAge:       60,
			},
			method:          http.MethodOptions,
			origin:          "http://localhost:3000",
			wantStatus:      http.StatusNoContent,
			wantAllowOrigin: "http://localhost:3000",
			wantMethods:     "GET, POST",
			wantVary:        "Origin",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			router := gin.New()
			router.Use(CORS(tt.config))
			router.Handle(tt.method, "/resource", func(c *gin.Context) {
				c.Status(http.StatusOK)
			})

			req := httptest.NewRequest(tt.method, "/resource", nil)
			if tt.origin != "" {
				req.Header.Set("Origin", tt.origin)
			}
			rec := httptest.NewRecorder()

			router.ServeHTTP(rec, req)

			if rec.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d", rec.Code, tt.wantStatus)
			}
			if got := rec.Header().Get("Access-Control-Allow-Origin"); got != tt.wantAllowOrigin {
				t.Fatalf("Access-Control-Allow-Origin = %q, want %q", got, tt.wantAllowOrigin)
			}
			if got := rec.Header().Get("Access-Control-Allow-Methods"); got != tt.wantMethods {
				t.Fatalf("Access-Control-Allow-Methods = %q, want %q", got, tt.wantMethods)
			}
			if got := rec.Header().Get("Vary"); got != tt.wantVary {
				t.Fatalf("Vary = %q, want %q", got, tt.wantVary)
			}
		})
	}
}
