package middleware

import (
	"errors"

	"github.com/gin-gonic/gin"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"

	"github.com/quboliu/code-scalpel/backend/pkg/observability/tracing"
)

// Tracing 为每个 HTTP 请求创建 server span，并把新 context 传入后续 Gin handler。
func Tracing() gin.HandlerFunc {
	tracer := tracing.Tracer("github.com/quboliu/code-scalpel/backend/pkg/api/middleware")

	return func(c *gin.Context) {
		route := c.FullPath()
		if route == "" {
			route = c.Request.URL.Path
		}

		ctx, span := tracer.Start(c.Request.Context(), "http "+route, trace.WithSpanKind(trace.SpanKindServer))
		defer span.End()

		c.Request = c.Request.WithContext(ctx)
		span.SetAttributes(
			attribute.String("http.method", c.Request.Method),
			attribute.String("http.route", route),
		)

		c.Next()

		if finalRoute := c.FullPath(); finalRoute != "" && finalRoute != route {
			route = finalRoute
			span.SetName("http " + route)
			span.SetAttributes(attribute.String("http.route", route))
		}

		status := c.Writer.Status()
		span.SetAttributes(attribute.Int("http.status_code", status))
		if len(c.Errors) > 0 {
			err := errors.New(c.Errors.String())
			span.RecordError(err)
			span.SetStatus(codes.Error, err.Error())
			return
		}
		if status >= 500 {
			span.SetStatus(codes.Error, "http server error")
		}
	}
}
