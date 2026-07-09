package middleware

import (
	"bytes"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/observability/tracing"
)

type ErrorEnvelopeResponse struct {
	RequestID string `json:"request_id"`
	TraceID   string `json:"trace_id"`
	Code      string `json:"code"`
	Message   string `json:"message"`
	Details   any    `json:"details"`
}

// ErrorEnvelope normalizes every JSON-ish 4xx/5xx response into the commercial
// API error contract without forcing handlers to migrate in one big bang.
func ErrorEnvelope() gin.HandlerFunc {
	return func(c *gin.Context) {
		writer := &errorEnvelopeWriter{ResponseWriter: c.Writer}
		c.Writer = writer

		c.Next()

		if !writer.capture {
			return
		}

		envelope := buildErrorEnvelope(c, writer.status, writer.body.Bytes())
		payload, err := json.Marshal(envelope)
		if err != nil {
			payload = []byte(`{"request_id":"` + envelope.RequestID + `","trace_id":"` + envelope.TraceID + `","code":"internal_error","message":"Internal server error","details":null}`)
		}

		header := writer.Header()
		header.Set("Content-Type", "application/json; charset=utf-8")
		header.Set(HeaderRequestID, envelope.RequestID)
		header.Set(HeaderTraceID, envelope.TraceID)
		header.Del("Content-Length")

		writer.ResponseWriter.WriteHeader(writer.status)
		_, _ = writer.ResponseWriter.Write(append(payload, '\n'))
		writer.size = len(payload) + 1
	}
}

type errorEnvelopeWriter struct {
	gin.ResponseWriter
	status      int
	size        int
	wroteHeader bool
	capture     bool
	body        bytes.Buffer
}

func (w *errorEnvelopeWriter) WriteHeader(code int) {
	if code == 0 {
		return
	}
	w.status = code
	w.wroteHeader = true
	if code >= http.StatusBadRequest {
		w.capture = true
		return
	}
	w.ResponseWriter.WriteHeader(code)
}

func (w *errorEnvelopeWriter) WriteHeaderNow() {
	if w.wroteHeader {
		return
	}
	status := w.status
	if status == 0 {
		status = http.StatusOK
	}
	w.WriteHeader(status)
}

func (w *errorEnvelopeWriter) Write(data []byte) (int, error) {
	if !w.wroteHeader {
		w.WriteHeader(http.StatusOK)
	}
	if w.capture {
		return w.body.Write(data)
	}
	n, err := w.ResponseWriter.Write(data)
	w.size += n
	return n, err
}

func (w *errorEnvelopeWriter) WriteString(s string) (int, error) {
	if !w.wroteHeader {
		w.WriteHeader(http.StatusOK)
	}
	if w.capture {
		return w.body.WriteString(s)
	}
	n, err := w.ResponseWriter.WriteString(s)
	w.size += n
	return n, err
}

func (w *errorEnvelopeWriter) Status() int {
	if w.status != 0 {
		return w.status
	}
	return w.ResponseWriter.Status()
}

func (w *errorEnvelopeWriter) Size() int {
	if w.capture {
		return w.body.Len()
	}
	if w.size > 0 {
		return w.size
	}
	return w.ResponseWriter.Size()
}

func (w *errorEnvelopeWriter) Written() bool {
	if w.capture {
		return w.wroteHeader
	}
	return w.ResponseWriter.Written()
}

func buildErrorEnvelope(c *gin.Context, status int, body []byte) ErrorEnvelopeResponse {
	requestID := GetRequestID(c)
	if requestID == "" {
		requestID = uuidLikeFallback()
	}
	traceID, _ := tracing.SpanIDs(c.Request.Context())
	if traceID == "" {
		traceID = requestID
	}
	c.Header(HeaderTraceID, traceID)

	message := http.StatusText(status)
	if message == "" {
		message = "Request failed"
	}
	code := defaultErrorCode(status)
	var details any

	var legacy map[string]any
	if err := json.Unmarshal(bytes.TrimSpace(body), &legacy); err == nil && legacy != nil {
		if rawCode, ok := legacy["code"].(string); ok && isSafeErrorCode(rawCode) {
			code = rawCode
		}
		if rawMessage, ok := legacy["message"].(string); ok && strings.TrimSpace(rawMessage) != "" {
			message = rawMessage
		} else if rawError, ok := legacy["error"].(string); ok && strings.TrimSpace(rawError) != "" {
			message = rawError
		}
		if value, ok := legacy["details"]; ok {
			details = value
		} else if value, ok := legacy["detail"]; ok {
			details = value
		}
	} else if text := strings.TrimSpace(string(body)); text != "" {
		message = text
	}

	return ErrorEnvelopeResponse{
		RequestID: requestID,
		TraceID:   traceID,
		Code:      code,
		Message:   message,
		Details:   details,
	}
}

func defaultErrorCode(status int) string {
	switch status {
	case http.StatusBadRequest:
		return "bad_request"
	case http.StatusUnauthorized:
		return "unauthorized"
	case http.StatusForbidden:
		return "forbidden"
	case http.StatusNotFound:
		return "not_found"
	case http.StatusConflict:
		return "conflict"
	case http.StatusRequestEntityTooLarge:
		return "payload_too_large"
	case http.StatusTooManyRequests:
		return "rate_limited"
	case http.StatusBadGateway:
		return "bad_gateway"
	case http.StatusServiceUnavailable:
		return "service_unavailable"
	default:
		if status >= http.StatusInternalServerError {
			return "internal_error"
		}
		return "request_failed"
	}
}

func isSafeErrorCode(code string) bool {
	if code == "" || len(code) > 80 {
		return false
	}
	for _, r := range code {
		if r >= 'a' && r <= 'z' {
			continue
		}
		if r >= '0' && r <= '9' {
			continue
		}
		if r == '_' {
			continue
		}
		return false
	}
	return true
}

func uuidLikeFallback() string {
	return uuid.NewString()
}
