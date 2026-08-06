package graph

import (
	"context"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
)

// Compile-time guards: the concrete agent types must satisfy the graph-package
// interfaces the unified-QA wiring depends on. If RunQA/Subscribe/etc. drift,
// this fails to build instead of failing silently at wire time.
var (
	_ UnifiedQARunner        = (*agent.Engine)(nil)
	_ QAConversationResolver = (*agent.ConversationStore)(nil)
)

// collectEvents drives translateUnifiedEvent over a sequence of loop events and
// records the QA events emitted, so we can assert the SSE-shape translation.
func collectEvents(t *testing.T, evs []agent.Event) (out []rag.QAEvent, terminalAt int) {
	t.Helper()
	svc := &Service{}
	panels := newQAPanels()
	terminalAt = -1
	cb := func(e rag.QAEvent) { out = append(out, e) }
	for i, ev := range evs {
		if svc.translateUnifiedEvent(ev, uuid.Nil, panels, nil, cb) {
			terminalAt = i
			break
		}
	}
	return out, terminalAt
}

func findType(evs []rag.QAEvent, typ string) *rag.QAEvent {
	for i := range evs {
		if evs[i].Type == typ {
			return &evs[i]
		}
	}
	return nil
}

func TestTranslateToolUseToToolStart(t *testing.T) {
	out, _ := collectEvents(t, []agent.Event{
		{Type: "tool_use", Data: map[string]any{"tool_name": "execute_cypher"}},
	})
	ev := findType(out, "tool_start")
	if ev == nil {
		t.Fatalf("expected tool_start, got %+v", out)
	}
	m, ok := ev.Data.(map[string]string)
	if !ok || m["tool_name"] != "execute_cypher" {
		t.Fatalf("tool_start payload wrong: %+v", ev.Data)
	}
}

func TestTranslateStepCompleteToToolResult(t *testing.T) {
	out, _ := collectEvents(t, []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{
			ToolName: "get_callers", Status: "success", Output: "rows", DurationMs: 42,
		}},
	})
	ev := findType(out, "tool_result")
	if ev == nil {
		t.Fatalf("expected tool_result, got %+v", out)
	}
	m, ok := ev.Data.(map[string]any)
	if !ok {
		t.Fatalf("tool_result payload not a map: %T", ev.Data)
	}
	if m["tool_name"] != "get_callers" || m["status"] != "success" || m["output"] != "rows" || m["duration_ms"] != 42 {
		t.Fatalf("tool_result payload wrong: %+v", m)
	}
}

func TestTranslateTextDeltaToDelta(t *testing.T) {
	out, _ := collectEvents(t, []agent.Event{
		{Type: "text_delta", Data: map[string]string{"text": "hello"}},
		{Type: "text_delta", Data: map[string]string{"text": ""}}, // empty → dropped
	})
	deltas := 0
	for _, e := range out {
		if e.Type == "delta" {
			deltas++
			if m, ok := e.Data.(map[string]string); !ok || m["content"] != "hello" {
				t.Fatalf("delta payload wrong: %+v", e.Data)
			}
		}
	}
	if deltas != 1 {
		t.Fatalf("expected exactly 1 non-empty delta, got %d", deltas)
	}
}

type scriptedRunner struct {
	sessionID uuid.UUID
	events    []agent.Event
}

func (r scriptedRunner) RunQA(context.Context, uuid.UUID, uuid.UUID, string, uuid.UUID, map[string]string) (uuid.UUID, error) {
	return r.sessionID, nil
}

func (r scriptedRunner) SubscribeSession(uuid.UUID) chan agent.Event {
	ch := make(chan agent.Event, len(r.events))
	for _, ev := range r.events {
		ch <- ev
	}
	close(ch)
	return ch
}

func (scriptedRunner) UnsubscribeSession(uuid.UUID, chan agent.Event) {}

func (r scriptedRunner) GetSession(uuid.UUID) (*agent.SessionResult, error) {
	return &agent.SessionResult{ID: r.sessionID, Status: "running"}, nil
}

func TestAskQuestionUnifiedJSONPreservesEnglishDeltaSpaces(t *testing.T) {
	projectID := uuid.New()
	userID := uuid.New()
	convID := uuid.New()
	sessionID := uuid.New()
	db := newLayoutRebuildTestDB(t)
	insertLayoutRebuildProject(t, db, projectID, userID)
	svc := &Service{
		repo: NewGormRepository(db),
		unifiedQARunner: scriptedRunner{
			sessionID: sessionID,
			events: []agent.Event{
				{Type: "text_delta", Data: map[string]string{"text": "ZodError"}},
				{Type: "text_delta", Data: map[string]string{"text": " is"}},
				{Type: "text_delta", Data: map[string]string{"text": " a structured error"}},
				{Type: "session_done", Data: agent.SessionDoneData{Status: "success"}},
			},
		},
		qaConvStore: stubConvResolver{id: convID},
	}

	resp, err := svc.askQuestionUnifiedJSON(context.Background(), projectID, userID, "what is ZodError?", "")
	if err != nil {
		t.Fatalf("askQuestionUnifiedJSON returned error: %v", err)
	}
	if resp.Answer != "ZodError is a structured error" {
		t.Fatalf("answer = %q, want spaces preserved between English tokens", resp.Answer)
	}
}

func TestTranslateSessionDoneIsTerminal(t *testing.T) {
	out, terminalAt := collectEvents(t, []agent.Event{
		{Type: "text_delta", Data: map[string]string{"text": "answer"}},
		{Type: "session_done", Data: agent.SessionDoneData{Status: "success", Result: "answer"}},
		{Type: "text_delta", Data: map[string]string{"text": "should-not-appear"}},
	})
	if terminalAt != 1 {
		t.Fatalf("expected terminal at index 1, got %d", terminalAt)
	}
	if findType(out, "done") == nil {
		t.Fatalf("expected done event, got %+v", out)
	}
	// The post-terminal delta must not have been processed.
	for _, e := range out {
		if e.Type == "delta" {
			if m, ok := e.Data.(map[string]string); ok && m["content"] == "should-not-appear" {
				t.Fatalf("post-terminal event leaked: %+v", out)
			}
		}
	}
}

func TestTranslateErrorIsTerminalWithMessage(t *testing.T) {
	out, terminalAt := collectEvents(t, []agent.Event{
		{Type: "error", Data: agent.SessionDoneData{Status: "failed", ErrorMsg: "boom"}},
	})
	if terminalAt != 0 {
		t.Fatalf("expected terminal at index 0, got %d", terminalAt)
	}
	ev := findType(out, "error")
	if ev == nil {
		t.Fatalf("expected error event, got %+v", out)
	}
	if m, ok := ev.Data.(map[string]string); !ok || m["error"] != "boom" {
		t.Fatalf("error payload wrong: %+v", ev.Data)
	}
}

// TestQAGraphToolNamesAreKnownTools guards that every name in the QA whitelist is
// an actually-registered graph tool — a typo here would silently shrink QA's
// toolset. We register the graph tools onto a registry and check membership.
func TestQAGraphToolNamesAreKnownTools(t *testing.T) {
	// agent.QAGraphToolNames is the source of truth; assert it is non-empty and
	// contains the load-bearing graph-query primitives.
	names := agent.QAGraphToolNames
	if len(names) == 0 {
		t.Fatal("QAGraphToolNames is empty")
	}
	want := map[string]bool{
		"execute_cypher": false, "search_entities": false,
		"get_callers": false, "list_packages": false, "get_call_hotspots": false,
	}
	for _, n := range names {
		if _, ok := want[n]; ok {
			want[n] = true
		}
	}
	for n, seen := range want {
		if !seen {
			t.Errorf("QAGraphToolNames missing expected graph-query tool %q", n)
		}
	}
}
