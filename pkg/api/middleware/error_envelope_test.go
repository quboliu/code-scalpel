package middleware

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestRequestIDAndErrorEnvelope(t *testing.T) {
	gin.SetMode(gin.TestMode)

	router := gin.New()
	router.Use(RequestID(), ErrorEnvelope())
	router.GET("/bad", func(c *gin.Context) {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid request body",
			"details": "field name is required",
		})
	})
	router.GET("/coded", func(c *gin.Context) {
		c.JSON(http.StatusConflict, gin.H{
			"code":    "version_conflict",
			"message": "Version conflict",
			"details": gin.H{"expected": 2},
		})
	})

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/bad", nil)
	req.Header.Set(HeaderRequestID, "req-test-123")
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusBadRequest)
	}
	if got := rec.Header().Get(HeaderRequestID); got != "req-test-123" {
		t.Fatalf("X-Request-Id = %q, want req-test-123", got)
	}
	if got := rec.Header().Get(HeaderTraceID); got != "req-test-123" {
		t.Fatalf("X-Trace-Id = %q, want request id fallback", got)
	}

	body := decodeEnvelope(t, rec)
	if body.RequestID != "req-test-123" {
		t.Fatalf("request_id = %q", body.RequestID)
	}
	if body.TraceID != "req-test-123" {
		t.Fatalf("trace_id = %q", body.TraceID)
	}
	if body.Code != "bad_request" {
		t.Fatalf("code = %q, want bad_request", body.Code)
	}
	if body.Message != "Invalid request body" {
		t.Fatalf("message = %q", body.Message)
	}
	if body.Details != "field name is required" {
		t.Fatalf("details = %#v", body.Details)
	}

	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/coded", nil)
	router.ServeHTTP(rec, req)
	body = decodeEnvelope(t, rec)
	if body.Code != "version_conflict" {
		t.Fatalf("coded code = %q", body.Code)
	}
	if details, ok := body.Details.(map[string]any); !ok || details["expected"].(float64) != 2 {
		t.Fatalf("coded details = %#v", body.Details)
	}
}

func TestErrorEnvelopeDefaultCodes(t *testing.T) {
	gin.SetMode(gin.TestMode)

	statuses := map[string]struct {
		status int
		code   string
	}{
		"/unauthorized": {http.StatusUnauthorized, "unauthorized"},
		"/forbidden":    {http.StatusForbidden, "forbidden"},
		"/not-found":    {http.StatusNotFound, "not_found"},
		"/conflict":     {http.StatusConflict, "conflict"},
		"/server-error": {http.StatusInternalServerError, "internal_error"},
	}

	router := gin.New()
	router.Use(RequestID(), ErrorEnvelope())
	for path, tt := range statuses {
		status := tt.status
		router.GET(path, func(c *gin.Context) {
			c.JSON(status, gin.H{"error": http.StatusText(status)})
		})
	}

	for path, tt := range statuses {
		t.Run(path, func(t *testing.T) {
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodGet, path, nil)
			router.ServeHTTP(rec, req)

			if rec.Code != tt.status {
				t.Fatalf("status = %d, want %d", rec.Code, tt.status)
			}
			body := decodeEnvelope(t, rec)
			if body.Code != tt.code {
				t.Fatalf("code = %q, want %q", body.Code, tt.code)
			}
			if body.RequestID == "" || body.TraceID == "" {
				t.Fatalf("missing ids: %#v", body)
			}
		})
	}
}

func TestErrorEnvelopeWrapsTextErrorsAndKeepsSuccessPassthrough(t *testing.T) {
	gin.SetMode(gin.TestMode)

	router := gin.New()
	router.Use(RequestID(), ErrorEnvelope())
	router.GET("/text-error", func(c *gin.Context) {
		c.String(http.StatusInternalServerError, "database unavailable")
	})
	router.GET("/ok", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"ok": true})
	})

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/text-error", nil)
	router.ServeHTTP(rec, req)
	body := decodeEnvelope(t, rec)
	if body.Code != "internal_error" || body.Message != "database unavailable" {
		t.Fatalf("text envelope = %#v", body)
	}
	if !strings.Contains(rec.Header().Get("Content-Type"), "application/json") {
		t.Fatalf("content-type = %q", rec.Header().Get("Content-Type"))
	}

	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/ok", nil)
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	if strings.Contains(rec.Body.String(), "request_id") {
		t.Fatalf("success response was wrapped: %s", rec.Body.String())
	}
}

func TestErrorEnvelopeWrapsRecoveryResponses(t *testing.T) {
	gin.SetMode(gin.TestMode)

	router := gin.New()
	router.Use(
		RequestID(),
		ErrorEnvelope(),
		gin.CustomRecoveryWithWriter(io.Discard, func(c *gin.Context, _ any) {
			c.AbortWithStatus(http.StatusInternalServerError)
		}),
	)
	router.GET("/panic", func(c *gin.Context) {
		panic("boom")
	})

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/panic", nil)
	req.Header.Set(HeaderRequestID, "req-panic-123")
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusInternalServerError)
	}
	body := decodeEnvelope(t, rec)
	if body.RequestID != "req-panic-123" || body.TraceID != "req-panic-123" {
		t.Fatalf("ids = %#v", body)
	}
	if body.Code != "internal_error" {
		t.Fatalf("code = %q, want internal_error", body.Code)
	}
	if body.Message != http.StatusText(http.StatusInternalServerError) {
		t.Fatalf("message = %q", body.Message)
	}
}

func decodeEnvelope(t *testing.T, rec *httptest.ResponseRecorder) ErrorEnvelopeResponse {
	t.Helper()

	var body ErrorEnvelopeResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode envelope: %v; body=%s", err, rec.Body.String())
	}
	return body
}
