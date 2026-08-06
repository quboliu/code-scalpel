package middleware

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus/testutil"

	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/ratelimit"
)

func TestRateLimiterRejectsWithJSONAndMetric(t *testing.T) {
	gin.SetMode(gin.TestMode)
	scope := "test_rate_limit_reject"
	store := &stubRateLimitStore{decisions: []ratelimit.Decision{{Allowed: false}}}
	router := gin.New()
	router.Use(NewRateLimiter(store, scope, 1, 1, func(*gin.Context) string { return "subject" }).Middleware())
	router.GET("/", func(c *gin.Context) {
		c.Status(http.StatusNoContent)
	})

	beforeLimited := testutil.ToFloat64(metrics.HTTPRateLimitedTotal.WithLabelValues(scope))
	beforeFailOpen := testutil.ToFloat64(metrics.HTTPRateLimitFailOpenTotal.WithLabelValues(scope))
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/", nil)

	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusTooManyRequests)
	}
	var body map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("response json error = %v", err)
	}
	if body["error"] != "Rate limit exceeded" {
		t.Fatalf("error body = %q, want Rate limit exceeded", body["error"])
	}
	if got := testutil.ToFloat64(metrics.HTTPRateLimitedTotal.WithLabelValues(scope)) - beforeLimited; got != 1 {
		t.Fatalf("rate limited metric delta = %v, want 1", got)
	}
	if got := testutil.ToFloat64(metrics.HTTPRateLimitFailOpenTotal.WithLabelValues(scope)) - beforeFailOpen; got != 0 {
		t.Fatalf("fail-open metric delta = %v, want 0", got)
	}
	if store.calls != 1 {
		t.Fatalf("store calls = %d, want 1", store.calls)
	}
}

func TestRateLimiterRecordsFailOpenAndAllows(t *testing.T) {
	gin.SetMode(gin.TestMode)
	scope := "test_rate_limit_fail_open"
	store := &stubRateLimitStore{decisions: []ratelimit.Decision{{Allowed: true, FailOpen: true}}}
	router := gin.New()
	router.Use(NewRateLimiter(store, scope, 1, 1, func(*gin.Context) string { return "" }).Middleware())
	router.GET("/", func(c *gin.Context) {
		c.Status(http.StatusNoContent)
	})

	beforeLimited := testutil.ToFloat64(metrics.HTTPRateLimitedTotal.WithLabelValues(scope))
	beforeFailOpen := testutil.ToFloat64(metrics.HTTPRateLimitFailOpenTotal.WithLabelValues(scope))
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.RemoteAddr = "192.0.2.10:1234"

	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusNoContent)
	}
	if got := testutil.ToFloat64(metrics.HTTPRateLimitFailOpenTotal.WithLabelValues(scope)) - beforeFailOpen; got != 1 {
		t.Fatalf("fail-open metric delta = %v, want 1", got)
	}
	if got := testutil.ToFloat64(metrics.HTTPRateLimitedTotal.WithLabelValues(scope)) - beforeLimited; got != 0 {
		t.Fatalf("rate limited metric delta = %v, want 0", got)
	}
	if store.lastKey == "" {
		t.Fatal("store key is empty, want ClientIP fallback")
	}
}

type stubRateLimitStore struct {
	decisions []ratelimit.Decision
	calls     int
	lastKey   string
}

func (s *stubRateLimitStore) Allow(_ context.Context, _ string, key string, _ float64, _ int) ratelimit.Decision {
	s.calls++
	s.lastKey = key
	if len(s.decisions) == 0 {
		return ratelimit.Decision{Allowed: true}
	}
	decision := s.decisions[0]
	s.decisions = s.decisions[1:]
	return decision
}
