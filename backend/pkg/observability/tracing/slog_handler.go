package tracing

import (
	"context"
	"log/slog"
)

type slogHandler struct {
	inner slog.Handler
}

// NewSlogHandler 包装底层 handler，在 Handle 时从 ctx 注入 trace_id/span_id。
func NewSlogHandler(inner slog.Handler) slog.Handler {
	return slogHandler{inner: inner}
}

func (h slogHandler) Enabled(ctx context.Context, level slog.Level) bool {
	return h.inner.Enabled(ctx, level)
}

func (h slogHandler) Handle(ctx context.Context, record slog.Record) error {
	traceID, spanID := SpanIDs(ctx)
	if traceID != "" && spanID != "" {
		record.AddAttrs(
			slog.String("trace_id", traceID),
			slog.String("span_id", spanID),
		)
	}
	return h.inner.Handle(ctx, record)
}

func (h slogHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	return slogHandler{inner: h.inner.WithAttrs(attrs)}
}

func (h slogHandler) WithGroup(name string) slog.Handler {
	return slogHandler{inner: h.inner.WithGroup(name)}
}
