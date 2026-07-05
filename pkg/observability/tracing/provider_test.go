package tracing

import (
	"context"
	"testing"

	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/trace"
	"go.opentelemetry.io/otel/trace/noop"
)

func TestInitDisabledReturnsNoopAndSafeShutdown(t *testing.T) {
	oldProvider := otel.GetTracerProvider()
	t.Cleanup(func() {
		otel.SetTracerProvider(oldProvider)
	})

	shutdown, err := Init(context.Background(), Config{
		Enabled:     false,
		ServiceName: "test-service",
	})
	if err != nil {
		t.Fatalf("Init() error = %v", err)
	}
	if shutdown == nil {
		t.Fatal("Init() shutdown = nil, want non-nil no-op")
	}
	if _, ok := otel.GetTracerProvider().(noop.TracerProvider); !ok {
		t.Fatalf("global tracer provider = %T, want noop.TracerProvider", otel.GetTracerProvider())
	}
	if err := shutdown(context.Background()); err != nil {
		t.Fatalf("shutdown() error = %v", err)
	}
	if err := shutdown(context.Background()); err != nil {
		t.Fatalf("second shutdown() error = %v", err)
	}
}

func TestSpanIDsWithoutSpanReturnsEmpty(t *testing.T) {
	traceID, spanID := SpanIDs(context.Background())
	if traceID != "" || spanID != "" {
		t.Fatalf("SpanIDs() = (%q, %q), want empty strings", traceID, spanID)
	}
}

func TestSpanIDsWithSpanContext(t *testing.T) {
	traceID := trace.TraceID{0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10}
	spanID := trace.SpanID{0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18}
	ctx := trace.ContextWithSpanContext(context.Background(), trace.NewSpanContext(trace.SpanContextConfig{
		TraceID: traceID,
		SpanID:  spanID,
	}))

	gotTraceID, gotSpanID := SpanIDs(ctx)
	if gotTraceID != traceID.String() || gotSpanID != spanID.String() {
		t.Fatalf("SpanIDs() = (%q, %q), want (%q, %q)", gotTraceID, gotSpanID, traceID.String(), spanID.String())
	}
}
