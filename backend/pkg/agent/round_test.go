package agent

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// scriptedProducer is a roundProducer fake that returns predefined rounds without
// any LLM. It is the primary test surface for the deep native loop body: the loop
// is provider-agnostic, so a scripted producer drives every stop-reason branch,
// tool execution, and recovery path deterministically. It records each request it
// receives so tests can assert what the loop body fed back across rounds.
type scriptedProducer struct {
	rounds  []roundResult
	calls   int
	seenReq []ChatCompletionRequest
}

func (p *scriptedProducer) Produce(_ context.Context, _ uuid.UUID, req ChatCompletionRequest) (roundResult, error) {
	p.seenReq = append(p.seenReq, req)
	idx := p.calls
	if idx >= len(p.rounds) {
		idx = len(p.rounds) - 1
	}
	p.calls++
	return p.rounds[idx], nil
}

func TestRunNativeLoop_EndTurn_ScriptedProducer(t *testing.T) {
	store := newTestSessionStore(t)
	events := newBroadcaster()
	cfg := config.AgentConfig{MaxSteps: 10, StepTimeout: 5 * time.Second, MaxTimeout: 30 * time.Second}
	loop := NewAgentLoop(&mockChatLLM{}, "test-model", NewToolRegistry(), &mockExecutor{}, store, events, NewContextManager(0), cfg)
	session := createTestSession(t, store)
	_ = store.SetRunning(session.ID)

	producer := &scriptedProducer{rounds: []roundResult{
		{Content: []ContentBlock{{Type: "text", Text: "done"}}, StopReason: StopReasonEndTurn},
	}}

	loop.runNativeLoop(context.Background(), producer, session.ID, session.ProjectID.String(), "q", nil)

	if producer.calls != 1 {
		t.Errorf("expected 1 produce call, got %d", producer.calls)
	}
	s, err := store.GetSession(session.ID)
	if err != nil {
		t.Fatalf("get session: %v", err)
	}
	if s.Status != "success" {
		t.Errorf("status = %s, want success", s.Status)
	}
	if s.Result != "done" {
		t.Errorf("result = %q, want done", s.Result)
	}
}

func TestRunNativeLoop_ToolUseThenEndTurn_ScriptedProducer(t *testing.T) {
	store := newTestSessionStore(t)
	events := newBroadcaster()
	cfg := config.AgentConfig{MaxSteps: 10, StepTimeout: 5 * time.Second, MaxTimeout: 30 * time.Second}
	executor := &mockExecutor{results: map[string]string{"list_packages": `[{"name":"pkg/api"}]`}}
	loop := NewAgentLoop(&mockChatLLM{}, "test-model", NewToolRegistry(), executor, store, events, NewContextManager(0), cfg)
	session := createTestSession(t, store)
	_ = store.SetRunning(session.ID)

	producer := &scriptedProducer{rounds: []roundResult{
		{
			Content:    []ContentBlock{{Type: "tool_use", ToolUseID: "tu_1", ToolName: "list_packages", Input: json.RawMessage(`{"x":1}`)}},
			StopReason: StopReasonToolUse,
		},
		{Content: []ContentBlock{{Type: "text", Text: "report"}}, StopReason: StopReasonEndTurn},
	}}

	loop.runNativeLoop(context.Background(), producer, session.ID, session.ProjectID.String(), "分析 api", nil)

	if producer.calls != 2 {
		t.Fatalf("expected 2 produce calls, got %d", producer.calls)
	}
	// The loop must have executed the tool and fed a tool_result message back into
	// the 2nd round's request — this proves tool execution lives in the loop body.
	if len(producer.seenReq) < 2 {
		t.Fatalf("expected >=2 requests recorded, got %d", len(producer.seenReq))
	}
	foundToolResult := false
	for _, m := range producer.seenReq[1].Messages {
		if m.Role == RoleTool {
			foundToolResult = true
		}
	}
	if !foundToolResult {
		t.Errorf("2nd round request missing the tool_result message produced by the loop body")
	}
	s, _ := store.GetSession(session.ID)
	if s.Status != "success" || s.Result != "report" {
		t.Errorf("session = %s/%q, want success/report", s.Status, s.Result)
	}
}

func TestRunNativeLoop_MaxTokensRecovery_ScriptedProducer(t *testing.T) {
	store := newTestSessionStore(t)
	events := newBroadcaster()
	cfg := config.AgentConfig{MaxSteps: 10, StepTimeout: 5 * time.Second, MaxTimeout: 30 * time.Second}
	loop := NewAgentLoop(&mockChatLLM{}, "test-model", NewToolRegistry(), &mockExecutor{}, store, events, NewContextManager(0), cfg)
	session := createTestSession(t, store)
	_ = store.SetRunning(session.ID)

	producer := &scriptedProducer{rounds: []roundResult{
		{Content: []ContentBlock{{Type: "text", Text: "partial"}}, StopReason: StopReasonMaxTokens},
		{Content: []ContentBlock{{Type: "text", Text: "complete"}}, StopReason: StopReasonEndTurn},
	}}

	loop.runNativeLoop(context.Background(), producer, session.ID, session.ProjectID.String(), "q", nil)

	if producer.calls != 2 {
		t.Errorf("expected auto-continue → 2 produce calls, got %d", producer.calls)
	}
	s, _ := store.GetSession(session.ID)
	if s.Status != "success" || s.Result != "complete" {
		t.Errorf("session = %s/%q, want success/complete", s.Status, s.Result)
	}
}

// --- streaming adapter test ---

// mockStreamLLM implements StreamingChatCompletionProvider from a scripted event
// sequence (one slice per ChatCompleteStream call).
type mockStreamLLM struct {
	mockChatLLM
	streamScript [][]StreamEvent
	streamCalls  int
}

func (m *mockStreamLLM) SupportsStreaming() bool { return true }

func (m *mockStreamLLM) ChatCompleteStream(_ context.Context, _ ChatCompletionRequest) (<-chan StreamEvent, error) {
	idx := m.streamCalls
	if idx >= len(m.streamScript) {
		idx = len(m.streamScript) - 1
	}
	m.streamCalls++
	evs := m.streamScript[idx]
	ch := make(chan StreamEvent, len(evs)+1)
	for _, e := range evs {
		ch <- e
	}
	close(ch)
	return ch, nil
}

func TestStreamingProducer_AssemblesAndEmitsDeltas(t *testing.T) {
	events := newBroadcaster()
	streamLLM := &mockStreamLLM{streamScript: [][]StreamEvent{streamEventsFromResult(sampleResult())}}
	loop := &AgentLoop{llm: streamLLM, events: events}
	sp := &streamingProducer{l: loop}

	sid := uuid.New()
	ch := events.Subscribe(sid)
	defer events.Unsubscribe(sid, ch)

	res, err := sp.Produce(context.Background(), sid, ChatCompletionRequest{})
	if err != nil {
		t.Fatalf("produce: %v", err)
	}

	// Drain emitted events; require at least one text_delta (generation-phase event
	// is the producer's responsibility, not the loop body's).
	gotTextDelta := false
	draining := true
	for draining {
		select {
		case ev := <-ch:
			if ev.Type == "text_delta" {
				gotTextDelta = true
			}
		default:
			draining = false
		}
	}
	if !gotTextDelta {
		t.Errorf("streaming producer did not emit a text_delta event")
	}
	if res.StopReason != StopReasonToolUse {
		t.Errorf("stop reason = %q, want tool_use", res.StopReason)
	}
	if len(ExtractToolUses(res.Content)) != 2 {
		t.Errorf("expected 2 tool_use blocks assembled, got %d", len(ExtractToolUses(res.Content)))
	}
}

// --- equivalence contract test: batch vs streaming on the SAME logical output ---

func sampleResult() *ChatCompletionResult {
	return &ChatCompletionResult{
		Content: []ContentBlock{
			{Type: "text", Text: "hello"},
			{Type: "tool_use", ToolUseID: "tu_1", ToolName: "a", Input: json.RawMessage(`{"k":1}`)},
			{Type: "tool_use", ToolUseID: "tu_2", ToolName: "b", Input: json.RawMessage(`{"k":2}`)},
		},
		StopReason:       StopReasonToolUse,
		PromptTokens:     10,
		CompletionTokens: 20,
	}
}

// streamEventsFromResult lowers a ChatCompletionResult into the equivalent stream
// event sequence, so the contract test feeds genuinely identical logical output to
// both producers.
func streamEventsFromResult(res *ChatCompletionResult) []StreamEvent {
	var evs []StreamEvent
	for _, b := range res.Content {
		switch b.Type {
		case "text":
			evs = append(evs, StreamEvent{Type: "text_delta", Text: b.Text})
		case "tool_use":
			evs = append(evs, StreamEvent{Type: "tool_use_start", ToolUseID: b.ToolUseID, ToolName: b.ToolName})
			evs = append(evs, StreamEvent{Type: "tool_use_delta", ToolUseID: b.ToolUseID, InputJSON: string(b.Input)})
			evs = append(evs, StreamEvent{Type: "tool_use_end", ToolUseID: b.ToolUseID})
		}
	}
	evs = append(evs, StreamEvent{
		Type:             "message_end",
		StopReason:       res.StopReason,
		PromptTokens:     res.PromptTokens,
		CompletionTokens: res.CompletionTokens,
	})
	return evs
}

func TestProducerEquivalence_BatchVsStreaming(t *testing.T) {
	res := sampleResult()

	batchLLM := &mockChatLLM{responses: []ChatCompletionResult{*res}}
	bp := &batchProducer{l: &AgentLoop{llm: batchLLM, events: newBroadcaster()}}

	streamLLM := &mockStreamLLM{streamScript: [][]StreamEvent{streamEventsFromResult(res)}}
	sp := &streamingProducer{l: &AgentLoop{llm: streamLLM, events: newBroadcaster()}}

	sid := uuid.New()
	rb, err := bp.Produce(context.Background(), sid, ChatCompletionRequest{})
	if err != nil {
		t.Fatalf("batch produce: %v", err)
	}
	rs, err := sp.Produce(context.Background(), sid, ChatCompletionRequest{})
	if err != nil {
		t.Fatalf("stream produce: %v", err)
	}

	if rb.StopReason != rs.StopReason {
		t.Errorf("stop reason mismatch: batch=%q stream=%q", rb.StopReason, rs.StopReason)
	}
	if rb.Usage != rs.Usage {
		t.Errorf("usage mismatch: batch=%+v stream=%+v", rb.Usage, rs.Usage)
	}
	if !contentEqual(rb.Content, rs.Content) {
		t.Errorf("content mismatch:\n batch=%+v\n stream=%+v", rb.Content, rs.Content)
	}
}

func contentEqual(a, b []ContentBlock) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i].Type != b[i].Type ||
			a[i].Text != b[i].Text ||
			a[i].ToolUseID != b[i].ToolUseID ||
			a[i].ToolName != b[i].ToolName ||
			string(a[i].Input) != string(b[i].Input) {
			return false
		}
	}
	return true
}
