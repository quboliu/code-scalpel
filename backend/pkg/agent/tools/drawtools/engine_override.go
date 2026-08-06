package drawtools

import (
	"context"
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// fillEngineFromContext fills args["engine"] with the canvas engine ONLY when
// the model omitted it. It never overwrites a model-provided value — the
// silent-rewrite predecessor let the model keep believing it had switched
// engines (it then wrote mermaid-shaped intents that the backend used to
// generate drawio), which is exactly the认知分裂 the engine lock exists to
// prevent. Mismatches are rejected by enforceEngineLock instead.
func fillEngineFromContext(ctx context.Context, args map[string]any) {
	if args == nil {
		return
	}
	if strings.TrimSpace(stringArg(args, "engine")) != "" {
		return
	}
	if engine, ok := agent.DrawEngineFromContext(ctx); ok {
		args["engine"] = engine
	}
}

// enforceEngineLock rejects a tool call whose engine differs from the canvas
// engine seeded into ctx (draw surface). The error text doubles as the model's
// observation, so it teaches the recovery move instead of leaving the model to
// guess（失败协议：observation 必须回答「哪条假设错了、接下来怎么做」）.
func enforceEngineLock(ctx context.Context, args map[string]any) error {
	locked, ok := agent.DrawEngineFromContext(ctx)
	if !ok || strings.TrimSpace(locked) == "" {
		return nil
	}
	passed := strings.ToLower(strings.TrimSpace(stringArg(args, "engine")))
	if passed == "" {
		args["engine"] = locked
		return nil
	}
	if passed != strings.ToLower(strings.TrimSpace(locked)) {
		return fmt.Errorf(
			"engine is locked to %q for this canvas (you passed %q)。【恢复指引】用 engine=%q 原样重发本次调用，intent 内容保持不变；禁止换引擎，禁止按其它引擎的语法改写 intent",
			locked, passed, locked,
		)
	}
	return nil
}

func effectiveEngine(ctx context.Context, args map[string]any) string {
	if engine, ok := agent.DrawEngineFromContext(ctx); ok {
		return engine
	}
	return stringArg(args, "engine")
}
