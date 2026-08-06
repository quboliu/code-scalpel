package drawchat

import (
	"context"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// drainOne runs translateOne against a buffered channel and returns the events
// it produced plus whether the event was terminal. The Service receiver is only
// used for its (stateless here) helper methods, so a zero-value Service is fine.
// sourceToolUses is threaded into a fresh per-call turnState (the map is shared
// by reference so existing tests can still inspect it).
func drainOne(t *testing.T, ev agent.Event, engine string, sourceToolUses map[string]bool) ([]ChatEvent, bool) {
	t.Helper()
	s := &Service{}
	out := make(chan ChatEvent, 16)
	ts := &turnState{sourceToolUses: sourceToolUses, filter: &chatStreamFilter{}}
	terminal := s.translateOne(context.Background(), ev, engine, ts, out)
	close(out)
	var got []ChatEvent
	for e := range out {
		got = append(got, e)
	}
	return got, terminal
}

// drainSeq runs a sequence of loop events through ONE shared turnState (so the
// chat fence filter + sourceFinalEmitted carry across events, like a real turn)
// and returns every ChatEvent produced. Used to exercise the finalization-path
// fenced-block safety net.
func drainSeq(t *testing.T, engine string, evs ...agent.Event) []ChatEvent {
	t.Helper()
	s := &Service{}
	out := make(chan ChatEvent, 64)
	ts := &turnState{sourceToolUses: map[string]bool{}, filter: &chatStreamFilter{}}
	for _, ev := range evs {
		if s.translateOne(context.Background(), ev, engine, ts, out) {
			break
		}
	}
	close(out)
	var got []ChatEvent
	for e := range out {
		got = append(got, e)
	}
	return got
}

// textDelta / sessionDone are tiny constructors for drainSeq event sequences.
func textDelta(s string) agent.Event {
	return agent.Event{Type: "text_delta", Data: map[string]string{"text": s}}
}
func sessionDone() agent.Event {
	return agent.Event{Type: "session_done", Data: agent.SessionDoneData{Status: "success"}}
}

// TestTranslateOne_TextDelta maps loop text_delta → Draw chat.delta.
func TestTranslateOne_TextDelta(t *testing.T) {
	got, terminal := drainOne(t, agent.Event{
		Type: "text_delta",
		Data: map[string]string{"text": "你好"},
	}, "mermaid", map[string]bool{})
	if terminal {
		t.Fatal("text_delta should not be terminal")
	}
	if len(got) != 1 || got[0].Type != "chat.delta" {
		t.Fatalf("want one chat.delta, got %+v", got)
	}
	if m, ok := got[0].Data.(map[string]string); !ok || m["text"] != "你好" {
		t.Fatalf("chat.delta text mismatch: %+v", got[0].Data)
	}
}

// TestTranslateOne_SourceToolFlow verifies a generate_diagram_source tool_use
// followed by its tool_result yields source.delta + source.final (the diagram
// source comes from the tool RESULT, not the LLM prose — the Step 1 crux).
func TestTranslateOne_SourceToolFlow(t *testing.T) {
	withFakeRenderValidator(t, alwaysValidRenderValidator)
	sourceToolUses := map[string]bool{}

	// tool_use for a source-producing tool → marks the id + emits agent.tool_use.
	useEvents, _ := drainOne(t, agent.Event{
		Type: "tool_use",
		Data: map[string]any{
			"tool_use_id": "tu-1",
			"tool_name":   "generate_diagram_source",
			"args":        map[string]any{"engine": "mermaid"},
		},
	}, "mermaid", sourceToolUses)
	if len(useEvents) != 1 || useEvents[0].Type != "agent.tool_use" {
		t.Fatalf("want agent.tool_use, got %+v", useEvents)
	}
	if !sourceToolUses["tu-1"] {
		t.Fatal("tu-1 should be tracked as source-producing")
	}

	// tool_result for that id → source.delta + source.final + agent.tool_result.
	resEvents, _ := drainOne(t, agent.Event{
		Type: "tool_result",
		Data: map[string]any{
			"tool_use_id": "tu-1",
			"result":      `{"engine":"mermaid","source":"flowchart TD\nA-->B"}`,
			"is_error":    false,
		},
	}, "mermaid", sourceToolUses)

	var sawDelta, sawFinal, sawToolResult bool
	for _, e := range resEvents {
		switch e.Type {
		case "source.delta":
			sawDelta = true
		case "source.final":
			sawFinal = true
			if m, ok := e.Data.(map[string]string); !ok || m["source"] != "flowchart TD\nA-->B" {
				t.Fatalf("source.final source mismatch: %+v", e.Data)
			}
		case "agent.tool_result":
			sawToolResult = true
		}
	}
	if !sawDelta || !sawFinal || !sawToolResult {
		t.Fatalf("want source.delta+source.final+agent.tool_result, got %+v", resEvents)
	}
}

// TestTranslateOne_NonSourceTool keeps non-source tool results on the
// agent.tool_result lane (no source.* emission).
func TestTranslateOne_NonSourceTool(t *testing.T) {
	sourceToolUses := map[string]bool{}
	drainOne(t, agent.Event{
		Type: "tool_use",
		Data: map[string]any{"tool_use_id": "tu-2", "tool_name": "search_entities"},
	}, "mermaid", sourceToolUses)
	if sourceToolUses["tu-2"] {
		t.Fatal("search_entities must not be tracked as source-producing")
	}
	resEvents, _ := drainOne(t, agent.Event{
		Type: "tool_result",
		Data: map[string]any{"tool_use_id": "tu-2", "result": `{"hits":[]}`, "is_error": false},
	}, "mermaid", sourceToolUses)
	for _, e := range resEvents {
		if e.Type == "source.delta" || e.Type == "source.final" {
			t.Fatalf("non-source tool must not emit source events: %+v", resEvents)
		}
	}
}

// TestEmitSourceFromToolResult_ValidationGate confirms the codegen-discipline
// gate still rejects SQL DDL fed to a mermaid engine (parity with legacy Run).
func TestEmitSourceFromToolResult_ValidationGate(t *testing.T) {
	s := &Service{}
	out := make(chan ChatEvent, 16)
	s.emitSourceFromToolResult(context.Background(), "mermaid", `{"engine":"mermaid","source":"CREATE TABLE u (id int);"}`, out)
	close(out)
	var sawError, sawSource bool
	for e := range out {
		if e.Type == "error" {
			sawError = true
		}
		if e.Type == "source.delta" || e.Type == "source.final" {
			sawSource = true
		}
	}
	if !sawError {
		t.Fatal("SQL DDL into mermaid should be rejected as error")
	}
	if sawSource {
		t.Fatal("rejected source must not be emitted as source.*")
	}
}

// ---- fenced-block safety net (finalization path) ----

// chatText concatenates every chat.delta text; sourceFinal returns the last
// source.final source string (or "" if none). Test helpers.
func chatText(evs []ChatEvent) string {
	var b strings.Builder
	for _, e := range evs {
		if e.Type == "chat.delta" {
			if m, ok := e.Data.(map[string]string); ok {
				b.WriteString(m["text"])
			}
		}
	}
	return b.String()
}
func sourceFinals(evs []ChatEvent) []string {
	var out []string
	for _, e := range evs {
		if e.Type == "source.final" {
			if m, ok := e.Data.(map[string]string); ok {
				out = append(out, m["source"])
			}
		}
	}
	return out
}

// TestSafetyNet_FencedDumpRescued is the core fix: the model wrongly dumps the
// diagram source as a ```fence``` in its chat reply (no tool call). The turn
// must still deliver the source as source.final, and the raw fence must NOT
// reach the chat.
func TestSafetyNet_FencedDumpRescued(t *testing.T) {
	withFakeRenderValidator(t, alwaysValidRenderValidator)
	evs := drainSeq(t, "mermaid",
		textDelta("好的，我来画：\n```mermaid\nflowchart TD\n  A-->B\n```\n"),
		sessionDone(),
	)
	if strings.Contains(chatText(evs), "```") {
		t.Fatalf("raw fence must not reach chat, got chat=%q", chatText(evs))
	}
	finals := sourceFinals(evs)
	if len(finals) != 1 || finals[0] != "flowchart TD\n  A-->B" {
		t.Fatalf("want one rescued source.final, got %+v", finals)
	}
	if chatText(evs) != "好的，我来画：\n" {
		t.Fatalf("prose before fence should stream, got %q", chatText(evs))
	}
}

// TestSafetyNet_FencedDumpSplitDeltas verifies the rescue still works when the
// fence opener is split across text_delta chunks (partial backtick run held).
func TestSafetyNet_FencedDumpSplitDeltas(t *testing.T) {
	withFakeRenderValidator(t, alwaysValidRenderValidator)
	evs := drainSeq(t, "mermaid",
		textDelta("好的：\n``"),
		textDelta("`mermaid\nflowchart TD\nA-->B\n``"),
		textDelta("`\n"),
		sessionDone(),
	)
	if strings.Contains(chatText(evs), "```") {
		t.Fatalf("raw fence must not reach chat, got chat=%q", chatText(evs))
	}
	finals := sourceFinals(evs)
	if len(finals) != 1 || finals[0] != "flowchart TD\nA-->B" {
		t.Fatalf("split-delta rescue failed, got %+v", finals)
	}
}

// TestSafetyNet_NoFenceUnchanged confirms plain-prose replies stream unchanged
// and emit no source (the safety net is a no-op when the model behaves).
func TestSafetyNet_NoFenceUnchanged(t *testing.T) {
	evs := drainSeq(t, "mermaid",
		textDelta("我已经更新了图，"),
		textDelta("把退款状态连到了已支付。"),
		sessionDone(),
	)
	if got := chatText(evs); got != "我已经更新了图，把退款状态连到了已支付。" {
		t.Fatalf("plain prose must stream verbatim, got %q", got)
	}
	if len(sourceFinals(evs)) != 0 {
		t.Fatalf("no fence → no source.final, got %+v", sourceFinals(evs))
	}
}

// TestSafetyNet_InvalidFenceRestored confirms a non-diagram fence (e.g. ```bash)
// is NOT turned into canvas source — it is restored to the chat verbatim so no
// legitimate content is swallowed.
func TestSafetyNet_InvalidFenceRestored(t *testing.T) {
	evs := drainSeq(t, "mermaid",
		textDelta("看这段脚本：\n```bash\necho hi\n```\n"),
		sessionDone(),
	)
	if len(sourceFinals(evs)) != 0 {
		t.Fatalf("invalid fence must not become source, got %+v", sourceFinals(evs))
	}
	if !strings.Contains(chatText(evs), "```bash") {
		t.Fatalf("invalid fence should be restored to chat, got %q", chatText(evs))
	}
}

// TestSafetyNet_ToolUsedNoDoubleEmit confirms that when a tool already delivered
// source, the safety net does not double-emit (plain-prose reply → exactly one
// source.final, the tool's).
func TestSafetyNet_ToolUsedNoDoubleEmit(t *testing.T) {
	withFakeRenderValidator(t, alwaysValidRenderValidator)
	evs := drainSeq(t, "mermaid",
		agent.Event{Type: "tool_use", Data: map[string]any{
			"tool_use_id": "tu-1", "tool_name": "generate_diagram_source",
		}},
		agent.Event{Type: "tool_result", Data: map[string]any{
			"tool_use_id": "tu-1",
			"result":      `{"engine":"mermaid","source":"flowchart TD\nA-->B"}`,
			"is_error":    false,
		}},
		textDelta("已为你画好流程图。"),
		sessionDone(),
	)
	if finals := sourceFinals(evs); len(finals) != 1 || finals[0] != "flowchart TD\nA-->B" {
		t.Fatalf("tool source.final should be the only one, got %+v", finals)
	}
	if got := chatText(evs); got != "已为你画好流程图。" {
		t.Fatalf("prose should stream, got %q", got)
	}
}

// TestSafetyNet_ToolUsedDropsDuplicateDump confirms that if a tool delivered
// source AND the model also dumped a fence, the redundant dump is dropped (not
// re-emitted as source, not shown raw) while trailing prose survives.
func TestSafetyNet_ToolUsedDropsDuplicateDump(t *testing.T) {
	withFakeRenderValidator(t, alwaysValidRenderValidator)
	evs := drainSeq(t, "mermaid",
		agent.Event{Type: "tool_use", Data: map[string]any{
			"tool_use_id": "tu-1", "tool_name": "generate_diagram_source",
		}},
		agent.Event{Type: "tool_result", Data: map[string]any{
			"tool_use_id": "tu-1",
			"result":      `{"engine":"mermaid","source":"flowchart TD\nA-->B"}`,
			"is_error":    false,
		}},
		textDelta("画好了：\n```mermaid\nflowchart TD\nX-->Y\n```\n收工"),
		sessionDone(),
	)
	if finals := sourceFinals(evs); len(finals) != 1 || finals[0] != "flowchart TD\nA-->B" {
		t.Fatalf("only the tool source.final should survive, got %+v", finals)
	}
	if strings.Contains(chatText(evs), "```") {
		t.Fatalf("duplicate dump must not reach chat, got %q", chatText(evs))
	}
	if !strings.Contains(chatText(evs), "收工") {
		t.Fatalf("trailing prose should survive, got %q", chatText(evs))
	}
}

// TestExtractFirstFencedBlock unit-tests the fence parser directly.
func TestExtractFirstFencedBlock(t *testing.T) {
	body, after, ok := extractFirstFencedBlock("```mermaid\nflowchart TD\nA-->B\n```\ndone")
	if !ok || body != "flowchart TD\nA-->B" || after != "done" {
		t.Fatalf("parse mismatch: ok=%v body=%q after=%q", ok, body, after)
	}
	if _, _, ok := extractFirstFencedBlock("```mermaid\nflowchart TD\nA-->B\n"); ok {
		t.Fatal("unterminated fence must not parse ok")
	}
	if _, _, ok := extractFirstFencedBlock("no fence here"); ok {
		t.Fatal("no fence must not parse ok")
	}
}

// TestTranslateOne_Terminal verifies session_done / error are terminal and
// each closes the stream with a done event.
func TestTranslateOne_Terminal(t *testing.T) {
	doneEvents, doneTerm := drainOne(t, agent.Event{
		Type: "session_done",
		Data: agent.SessionDoneData{Status: "success", Result: "ok"},
	}, "mermaid", map[string]bool{})
	if !doneTerm {
		t.Fatal("session_done must be terminal")
	}
	if len(doneEvents) != 1 || doneEvents[0].Type != "done" {
		t.Fatalf("session_done should emit a single done, got %+v", doneEvents)
	}

	errEvents, errTerm := drainOne(t, agent.Event{
		Type: "error",
		Data: agent.SessionDoneData{Status: "failed", ErrorMsg: "boom"},
	}, "mermaid", map[string]bool{})
	if !errTerm {
		t.Fatal("error must be terminal")
	}
	var sawErr, sawDone bool
	for _, e := range errEvents {
		if e.Type == "error" {
			sawErr = true
		}
		if e.Type == "done" {
			sawDone = true
		}
	}
	if !sawErr || !sawDone {
		t.Fatalf("error event should emit error+done, got %+v", errEvents)
	}
}
