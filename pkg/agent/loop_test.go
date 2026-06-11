package agent

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestEffectiveMaxSteps(t *testing.T) {
	l := &AgentLoop{cfg: config.AgentConfig{MaxSteps: 20}}

	cases := []struct {
		name string
		opts map[string]string
		want int
	}{
		{"nil options falls back to global", nil, 20},
		{"absent max_steps falls back", map[string]string{"surface": "qa"}, 20},
		{"QA budget 12 tightens", map[string]string{"max_steps": "12"}, 12},
		{"value >= global cannot raise", map[string]string{"max_steps": "50"}, 20},
		{"value == global falls back", map[string]string{"max_steps": "20"}, 20},
		{"zero falls back", map[string]string{"max_steps": "0"}, 20},
		{"negative falls back", map[string]string{"max_steps": "-3"}, 20},
		{"unparseable falls back", map[string]string{"max_steps": "abc"}, 20},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := l.effectiveMaxSteps(c.opts); got != c.want {
				t.Errorf("effectiveMaxSteps(%v) = %d, want %d", c.opts, got, c.want)
			}
		})
	}
}

// newTestSessionStore creates an in-memory SessionStore for testing.
func newTestSessionStore(t *testing.T) *SessionStore {
	t.Helper()
	db := newTestDB(t)
	return NewSessionStore(db)
}

// createTestSession creates a test session in the store and returns it.
func createTestSession(t *testing.T, store *SessionStore) *models.AgentSession {
	t.Helper()
	projectID := uuid.New()
	userID := uuid.New()
	session, err := store.CreateSession(&projectID, userID, "ask", "free", `{"query":"test"}`)
	if err != nil {
		t.Fatalf("create test session: %v", err)
	}
	return session
}

// mockChatLLM implements ChatCompletionProvider for testing native tool_use mode.
type mockChatLLM struct {
	mockLLM       // embed for backward-compat methods
	responses     []ChatCompletionResult
	chatCallCount int
}

func (m *mockChatLLM) ChatComplete(_ context.Context, req ChatCompletionRequest) (*ChatCompletionResult, error) {
	idx := m.chatCallCount
	if idx >= len(m.responses) {
		idx = len(m.responses) - 1
	}
	m.chatCallCount++
	r := m.responses[idx]
	return &r, nil
}

func (m *mockChatLLM) SupportsToolUse() bool { return true }

func TestAgentLoop_NativeToolUse_EndTurn(t *testing.T) {
	// LLM immediately returns end_turn with text
	llm := &mockChatLLM{
		mockLLM: mockLLM{responses: []string{"fallback"}},
		responses: []ChatCompletionResult{
			{
				Content:    []ContentBlock{{Type: "text", Text: "分析完成：项目结构良好"}},
				StopReason: StopReasonEndTurn,
			},
		},
	}

	store := newTestSessionStore(t)
	executor := &mockExecutor{results: map[string]string{}}
	registry := NewToolRegistry()
	events := newBroadcaster()
	contextMgr := NewContextManager(0)
	cfg := config.AgentConfig{MaxSteps: 10, StepTimeout: 5 * time.Second, MaxTimeout: 30 * time.Second}

	loop := NewAgentLoop(llm, "test-model", registry, executor, store, events, contextMgr, cfg)

	if !loop.SupportsNativeToolUse() {
		t.Fatal("expected native tool_use support")
	}

	// Create session
	session := createTestSession(t, store)
	_ = store.SetRunning(session.ID)

	// Subscribe to events
	ch := events.Subscribe(session.ID)
	defer events.Unsubscribe(session.ID, ch)

	// Run loop
	ctx := context.Background()
	loop.runNativeLoop(ctx, &batchProducer{l: loop}, session.ID, session.ProjectID.String(), "分析项目", nil)

	// Verify session succeeded
	s, err := store.GetSession(session.ID)
	if err != nil {
		t.Fatalf("get session: %v", err)
	}
	if s.Status != "success" {
		t.Errorf("expected status=success, got %s", s.Status)
	}
	if s.Result != "分析完成：项目结构良好" {
		t.Errorf("unexpected result: %s", s.Result)
	}
}

func TestAgentLoop_NativeToolUse_ToolCall(t *testing.T) {
	// LLM first calls a tool, then returns end_turn
	toolArgs := json.RawMessage(`{"project_id":"test-proj","filter":"api"}`)
	llm := &mockChatLLM{
		mockLLM: mockLLM{responses: []string{"fallback"}},
		responses: []ChatCompletionResult{
			{
				Content: []ContentBlock{
					{Type: "text", Text: "让我先查看项目包列表"},
					{Type: "tool_use", ToolUseID: "tu_1", ToolName: "list_packages", Input: toolArgs},
				},
				StopReason: StopReasonToolUse,
			},
			{
				Content:    []ContentBlock{{Type: "text", Text: "## 分析报告\n\n项目包含 api 包"}},
				StopReason: StopReasonEndTurn,
			},
		},
	}

	store := newTestSessionStore(t)
	executor := &mockExecutor{results: map[string]string{
		"list_packages": `[{"name":"pkg/api","file_count":5}]`,
	}}
	registry := NewToolRegistry()
	events := newBroadcaster()
	contextMgr := NewContextManager(0)
	cfg := config.AgentConfig{MaxSteps: 10, StepTimeout: 5 * time.Second, MaxTimeout: 30 * time.Second}

	loop := NewAgentLoop(llm, "test-model", registry, executor, store, events, contextMgr, cfg)

	session := createTestSession(t, store)
	_ = store.SetRunning(session.ID)

	ch := events.Subscribe(session.ID)
	defer events.Unsubscribe(session.ID, ch)

	ctx := context.Background()
	loop.runNativeLoop(ctx, &batchProducer{l: loop}, session.ID, session.ProjectID.String(), "分析 api 包", nil)

	// Should have called LLM twice
	if llm.chatCallCount != 2 {
		t.Errorf("expected 2 LLM calls, got %d", llm.chatCallCount)
	}

	// Session should succeed
	s, err := store.GetSession(session.ID)
	if err != nil {
		t.Fatalf("get session: %v", err)
	}
	if s.Status != "success" {
		t.Errorf("expected status=success, got %s (error: %s)", s.Status, s.ErrorMsg)
	}

	// Should have recorded 1 tool step
	steps, err := store.GetSteps(session.ID)
	if err != nil {
		t.Fatalf("get steps: %v", err)
	}
	toolSteps := 0
	for _, step := range steps {
		if step.StepType == "act" {
			toolSteps++
			if step.ToolName != "list_packages" {
				t.Errorf("expected tool_name=list_packages, got %s", step.ToolName)
			}
		}
	}
	if toolSteps != 1 {
		t.Errorf("expected 1 tool step, got %d", toolSteps)
	}
}

// noToolUseLLM is a plain CompletionProvider without ChatCompletionProvider support.
// It is used to test the defensive error path in RunFreeForm when a non-tool_use
// provider somehow bypasses registration enforcement (direct loop construction).
type noToolUseLLM struct{}

func (n *noToolUseLLM) Name() string    { return "no-tool-use-llm" }
func (n *noToolUseLLM) Available() bool { return true }
func (n *noToolUseLLM) Complete(_ context.Context, _ CompletionRequest) (*CompletionResult, error) {
	return &CompletionResult{Content: "ok"}, nil
}

func TestAgentLoop_RunFreeForm_RequiresToolUse(t *testing.T) {
	// A provider that only implements CompletionProvider (no ChatCompletionProvider)
	// must cause RunFreeForm to fail the session with a clear error message
	// containing "不支持 tool_use". This tests the defensive fallback that guards
	// against bypassing the registration-time enforcement.
	llm := &noToolUseLLM{}

	store := newTestSessionStore(t)
	executor := &mockExecutor{results: map[string]string{}}
	registry := NewToolRegistry()
	events := newBroadcaster()
	contextMgr := NewContextManager(0)
	cfg := config.AgentConfig{MaxSteps: 5, StepTimeout: 5 * time.Second, MaxTimeout: 30 * time.Second}

	loop := NewAgentLoop(llm, "test-model", registry, executor, store, events, contextMgr, cfg)

	if loop.SupportsNativeToolUse() {
		t.Fatal("noToolUseLLM must not support native tool_use")
	}
	if loop.SupportsStreaming() {
		t.Fatal("noToolUseLLM must not support streaming")
	}

	session := createTestSession(t, store)
	_ = store.SetRunning(session.ID)

	ctx := context.Background()
	loop.RunFreeForm(ctx, session.ID, session.ProjectID.String(), "test query", nil)

	s, err := store.GetSession(session.ID)
	if err != nil {
		t.Fatalf("get session: %v", err)
	}
	if s.Status != "failed" {
		t.Errorf("expected status=failed, got %s", s.Status)
	}
	if !strings.Contains(s.ErrorMsg, "不支持 tool_use") {
		t.Errorf("error message should contain '不支持 tool_use', got: %s", s.ErrorMsg)
	}
}
