package drawtools

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

func applyForcedEngineArg(ctx context.Context, args map[string]any) {
	if args == nil {
		return
	}
	if engine, ok := agent.DrawEngineFromContext(ctx); ok {
		args["engine"] = engine
	}
}

func effectiveEngine(ctx context.Context, args map[string]any) string {
	if engine, ok := agent.DrawEngineFromContext(ctx); ok {
		return engine
	}
	return stringArg(args, "engine")
}
