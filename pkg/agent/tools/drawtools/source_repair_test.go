package drawtools

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/diagramsets"
)

// withFakeSourceValidator swaps defaultSourceValidator for the duration of a
// test, restoring it afterwards — the seam completeGeneralSourceWithRepair
// uses instead of hitting real mermaid-renderer/d2-renderer/plantuml-server
// containers over the network.
func withFakeSourceValidator(t *testing.T, fn sourceValidatorFunc) {
	t.Helper()
	prev := defaultSourceValidator
	defaultSourceValidator = fn
	t.Cleanup(func() { defaultSourceValidator = prev })
}

// alwaysValidValidator simulates a render backend that accepts everything —
// used by tests that only care about the "no repair needed" happy path.
func alwaysValidValidator(context.Context, string, string) error { return nil }

func TestCompleteGeneralSourceWithRepair_ValidFirstTry_NoRepairCall(t *testing.T) {
	withFakeSourceValidator(t, alwaysValidValidator)

	provider := &fakeSequenceProvider{responses: []string{"flowchart TD\n    A --> B"}}
	content, err := completeGeneralSourceWithRepair(context.Background(), provider, "test-model", "sys", "user", "mermaid")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if content != "flowchart TD\n    A --> B" {
		t.Fatalf("unexpected content: %q", content)
	}
	if provider.calls != 1 {
		t.Fatalf("expected exactly 1 LLM call when first draft validates, got %d", provider.calls)
	}
}

// TestCompleteGeneralSourceWithRepair_ReproducesNoteBugAndRepairs reproduces
// the actual live incident: the LLM's first draft embeds a
// `note[A] : "..."` construct into a mermaid flowchart — legal only in
// sequenceDiagram, not flowchart — which a real mermaid-renderer would 4xx
// on. The fake validator plays the renderer's role locally (task spec allows
// "一个可控的本地 mock"). The repair retry must fire exactly once, the
// diagnostic must reach the LLM, and the final content (the repaired,
// note-free draft) must be returned.
func TestCompleteGeneralSourceWithRepair_ReproducesNoteBugAndRepairs(t *testing.T) {
	badDraft := "flowchart TD\n    A[录入订单] --> B[校验] --> F[归档]\n" +
		`    note[A] : "记录订单信息并进入系统"`
	fixedDraft := "flowchart TD\n    A[录入订单: 记录订单信息并进入系统] --> B[校验] --> F[归档]"

	callCount := 0
	withFakeSourceValidator(t, func(_ context.Context, engine, source string) error {
		callCount++
		if engine != "mermaid" {
			t.Fatalf("expected mermaid engine, got %q", engine)
		}
		if strings.Contains(source, "note[") {
			return errors.New(`Mermaid 解析错误：Parse error on line 15: ... --> F    note[A] : "记录订单信息并进入系统"`)
		}
		return nil
	})

	provider := &fakeSequenceProvider{responses: []string{badDraft, fixedDraft}}
	content, err := completeGeneralSourceWithRepair(context.Background(), provider, "test-model", "sys", "user", "mermaid")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if content != fixedDraft {
		t.Fatalf("expected repaired draft, got %q", content)
	}
	if provider.calls != 2 {
		t.Fatalf("expected exactly one repair retry (2 LLM calls), got %d", provider.calls)
	}
	if callCount != 2 {
		t.Fatalf("expected validator invoked twice (draft + repair), got %d", callCount)
	}
	if !strings.Contains(provider.requests[1].UserPrompt, "note[A]") {
		t.Fatalf("repair prompt must carry the renderer's diagnostic back to the LLM, got: %s", provider.requests[1].UserPrompt)
	}
	if !strings.Contains(provider.requests[1].UserPrompt, badDraft) {
		t.Fatalf("repair prompt must carry the previous (bad) draft back to the LLM, got: %s", provider.requests[1].UserPrompt)
	}
}

func TestCompleteGeneralSourceWithRepair_StillInvalidAfterRepair_HardErrors(t *testing.T) {
	withFakeSourceValidator(t, func(context.Context, string, string) error {
		return errors.New("persistent syntax error")
	})

	provider := &fakeSequenceProvider{responses: []string{"bad v1", "bad v2"}}
	_, err := completeGeneralSourceWithRepair(context.Background(), provider, "test-model", "sys", "user", "mermaid")
	if err == nil {
		t.Fatal("expected a hard error when the repaired draft still fails validation")
	}
	if !strings.Contains(err.Error(), "persistent syntax error") {
		t.Fatalf("error should carry the render diagnostic, got: %v", err)
	}
	if provider.calls != 2 {
		t.Fatalf("expected exactly one repair retry (2 LLM calls, no infinite loop), got %d", provider.calls)
	}
}

func TestCompleteGeneralSourceWithRepair_BackendUnavailable_SkipsValidationNoRepair(t *testing.T) {
	withFakeSourceValidator(t, func(context.Context, string, string) error {
		return diagramsets.ErrRenderBackendUnavailable
	})

	provider := &fakeSequenceProvider{responses: []string{"flowchart TD\n    A --> B"}}
	content, err := completeGeneralSourceWithRepair(context.Background(), provider, "test-model", "sys", "user", "mermaid")
	if err != nil {
		t.Fatalf("a transient render-backend outage must not reject legitimate content, got: %v", err)
	}
	if content != "flowchart TD\n    A --> B" {
		t.Fatalf("unexpected content: %q", content)
	}
	if provider.calls != 1 {
		t.Fatalf("backend-unavailable must not trigger a repair retry, got %d LLM calls", provider.calls)
	}
}

func TestCompleteGeneralSourceWithRepair_UnvalidatedEngine_SkipsValidationEntirely(t *testing.T) {
	called := false
	withFakeSourceValidator(t, func(context.Context, string, string) error {
		called = true
		return errors.New("should never be invoked for markmap")
	})

	provider := &fakeSequenceProvider{responses: []string{"# 根\n- 子项"}}
	content, err := completeGeneralSourceWithRepair(context.Background(), provider, "test-model", "sys", "user", "markmap")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if content != "# 根\n- 子项" {
		t.Fatalf("unexpected content: %q", content)
	}
	if called {
		t.Fatal("markmap is out of scope for the render validate+repair loop")
	}
	if provider.calls != 1 {
		t.Fatalf("expected exactly 1 LLM call, got %d", provider.calls)
	}
}

// TestGenerateSourceToolMermaidRepairsNoteConstruct drives the incident
// through the actual GenerateSourceTool.Execute entry point (not just the
// internal helper), confirming the wiring in generate_source.go's generic
// branch actually invokes the repair loop end-to-end.
func TestGenerateSourceToolMermaidRepairsNoteConstruct(t *testing.T) {
	badDraft := "flowchart TD\n    A[录入订单] --> F[归档]\n" + `    note[A] : "记录订单信息"`
	fixedDraft := "flowchart TD\n    A[录入订单: 记录订单信息] --> F[归档]"

	withFakeSourceValidator(t, func(_ context.Context, engine, source string) error {
		if strings.Contains(source, "note[") {
			return errors.New("mermaid parse error: unexpected token note")
		}
		return nil
	})

	provider := &fakeSequenceProvider{responses: []string{badDraft, fixedDraft}}
	tool := &GenerateSourceTool{}
	tool.SetLLMProvider(provider, "test-model")

	out, err := tool.Execute(context.Background(), map[string]any{
		"engine": "mermaid",
		"intent": "画一个订单处理流程图，并给每个节点写一句简短注释",
	})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	res := out.(map[string]any)
	if res["source"] != fixedDraft {
		t.Fatalf("expected repaired mermaid source on the canvas, got: %v", res["source"])
	}
	if provider.calls != 2 {
		t.Fatalf("expected one repair retry, got %d LLM calls", provider.calls)
	}
}

// TestModifySourceToolPlantUMLRepairsSyntaxError exercises the analogous
// path in modify_source.go's generic branch for plantuml.
func TestModifySourceToolPlantUMLRepairsSyntaxError(t *testing.T) {
	badDraft := "@startuml\nAlice -> Bob : hello\n@enduml\nnote left of Alice\nbroken"
	fixedDraft := "@startuml\nAlice -> Bob : hello\nnote left of Alice : broken\n@enduml"

	withFakeSourceValidator(t, func(_ context.Context, engine, source string) error {
		if engine != "plantuml" {
			t.Fatalf("expected plantuml engine, got %q", engine)
		}
		if source == badDraft {
			return errors.New("plantuml syntax error: unterminated note block")
		}
		return nil
	})

	provider := &fakeSequenceProvider{responses: []string{badDraft, fixedDraft}}
	tool := &ModifySourceTool{}
	tool.SetLLMProvider(provider, "test-model")

	out, err := tool.Execute(context.Background(), map[string]any{
		"engine":         "plantuml",
		"current_source": "@startuml\nAlice -> Bob : hello\n@enduml",
		"instruction":    "给 Alice 加一条批注",
	})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	res := out.(map[string]any)
	if res["source"] != fixedDraft {
		t.Fatalf("expected repaired plantuml source, got: %v", res["source"])
	}
	if provider.calls != 2 {
		t.Fatalf("expected one repair retry, got %d LLM calls", provider.calls)
	}
}
