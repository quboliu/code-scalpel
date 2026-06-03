package drawchat

import (
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// drainOne runs translateOne against a buffered channel and returns the events
// it produced plus whether the event was terminal. The Service receiver is only
// used for its (stateless here) helper methods, so a zero-value Service is fine.
func drainOne(t *testing.T, ev agent.Event, engine string, sourceToolUses map[string]bool) ([]ChatEvent, bool) {
	t.Helper()
	s := &Service{}
	out := make(chan ChatEvent, 16)
	terminal := s.translateOne(ev, engine, sourceToolUses, out)
	close(out)
	var got []ChatEvent
	for e := range out {
		got = append(got, e)
	}
	return got, terminal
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
	s.emitSourceFromToolResult("mermaid", `{"engine":"mermaid","source":"CREATE TABLE u (id int);"}`, out)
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
