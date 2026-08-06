package drawtools

import (
	"context"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// 引擎锁从「静默覆写」改为「显式教学式报错」：静默覆写让模型保持错误认知
// （以为已切到 mermaid，按 mermaid 语法写 intent，后端却拿去生成 drawio），
// 真实事故 aa1f9a90 步骤 5-7。这里锁定新语义。
func TestEnforceEngineLock(t *testing.T) {
	ctx := agent.WithDrawEngine(context.Background(), "drawio")

	// 传错引擎 → 教学式报错，包含恢复指引
	args := map[string]any{"engine": "mermaid", "intent": "x"}
	err := enforceEngineLock(ctx, args)
	if err == nil {
		t.Fatal("mismatched engine must be rejected")
	}
	for _, m := range []string{`locked to "drawio"`, `you passed "mermaid"`, "【恢复指引】", "禁止换引擎"} {
		if !strings.Contains(err.Error(), m) {
			t.Errorf("lock error must contain %q, got %s", m, err.Error())
		}
	}

	// 引擎正确 → 放行
	if err := enforceEngineLock(ctx, map[string]any{"engine": "drawio"}); err != nil {
		t.Fatalf("matching engine must pass: %v", err)
	}

	// 模型漏传 engine → 补画布引擎放行（唯一合法值，不算违规）
	omitted := map[string]any{"intent": "x"}
	if err := enforceEngineLock(ctx, omitted); err != nil {
		t.Fatalf("omitted engine must be filled, not rejected: %v", err)
	}
	if omitted["engine"] != "drawio" {
		t.Fatalf("omitted engine filled = %v, want drawio", omitted["engine"])
	}

	// 无锁上下文（非 draw surface）→ 不干预
	if err := enforceEngineLock(context.Background(), map[string]any{"engine": "mermaid"}); err != nil {
		t.Fatalf("no lock in ctx must be a no-op: %v", err)
	}
}

// fillEngineFromContext 只补空，绝不覆写模型给的值（覆写即回到静默改写老路）。
func TestFillEngineFromContextNeverOverwrites(t *testing.T) {
	ctx := agent.WithDrawEngine(context.Background(), "drawio")
	args := map[string]any{"engine": "mermaid"}
	fillEngineFromContext(ctx, args)
	if args["engine"] != "mermaid" {
		t.Fatalf("fill must not overwrite, got %v", args["engine"])
	}
	empty := map[string]any{}
	fillEngineFromContext(ctx, empty)
	if empty["engine"] != "drawio" {
		t.Fatalf("fill on empty = %v, want drawio", empty["engine"])
	}
}
