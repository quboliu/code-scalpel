package agent

import (
	"context"
	"strings"
)

// drawEngineCtxKey carries the server-selected DrawChat engine through a
// freeform run. It is intentionally distinct from tool args: LLM-supplied
// engine values are advisory, while this value is trusted server context.
type drawEngineCtxKey struct{}

// WithDrawEngine returns a child context carrying the server-selected drawing
// engine for the current DrawChat conversation. Empty values are ignored.
func WithDrawEngine(ctx context.Context, engine string) context.Context {
	engine = strings.ToLower(strings.TrimSpace(engine))
	if engine == "" {
		return ctx
	}
	return context.WithValue(ctx, drawEngineCtxKey{}, engine)
}

// DrawEngineFromContext returns the server-selected DrawChat engine, when one
// has been seeded by WithDrawEngine.
func DrawEngineFromContext(ctx context.Context) (string, bool) {
	if ctx == nil {
		return "", false
	}
	engine, ok := ctx.Value(drawEngineCtxKey{}).(string)
	if !ok || engine == "" {
		return "", false
	}
	return engine, true
}
