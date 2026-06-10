package agent

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// integrationChatLLM implements ChatCompletionProvider for integration testing.
type integrationChatLLM struct {
	calls    int
	toolCall bool
}

func (m *integrationChatLLM) Name() string          { return "integ-chat" }
func (m *integrationChatLLM) Available() bool       { return true }
func (m *integrationChatLLM) SupportsToolUse() bool { return true }

func (m *integrationChatLLM) Complete(_ context.Context, req CompletionRequest) (*CompletionResult, error) {
	return &CompletionResult{Content: "mock", PromptTokens: 100, CompletionTokens: 50}, nil
}

func (m *integrationChatLLM) ChatComplete(_ context.Context, req ChatCompletionRequest) (*ChatCompletionResult, error) {
	m.calls++
	if m.toolCall && m.calls == 1 {
		return &ChatCompletionResult{
			Content: []ContentBlock{
				{Type: "text", Text: "让我查看项目包结构。"},
				{Type: "tool_use", ToolUseID: "tu_1", ToolName: "list_packages",
					Input: json.RawMessage(`{"project_id":"test-proj"}`)},
			},
			StopReason: StopReasonToolUse, PromptTokens: 500, CompletionTokens: 100,
		}, nil
	}
	return &ChatCompletionResult{
		Content: []ContentBlock{
			{Type: "text", Text: "# 分析报告\n\n项目包含以下包：\n- pkg/a\n- pkg/b"},
		},
		StopReason: StopReasonEndTurn, PromptTokens: 800, CompletionTokens: 200,
	}, nil
}

type integrationToolExec struct {
	resultSize int
}

func (m *integrationToolExec) ListTools() []string { return []string{"list_packages"} }
func (m *integrationToolExec) ListToolInfos() []ToolInfo {
	return []ToolInfo{{Name: "list_packages", Description: "列出包"}}
}
func (m *integrationToolExec) Execute(_ context.Context, _, _ string) (string, error) {
	size := m.resultSize
	if size <= 0 {
		size = 200
	}
	return strings.Repeat("x", size), nil
}

func newIntegrationEngine(t *testing.T, llm CompletionProvider, resultSize int) (*Engine, *SessionStore) {
	t.Helper()
	db := newTestDB(t)
	store := NewSessionStore(db)
	executor := &integrationToolExec{resultSize: resultSize}
	cfg := config.AgentConfig{
		MaxSteps: 10, StepTimeout: 5 * time.Second, MaxTimeout: 30 * time.Second,
		MaxParallel: 3, ContextWindowSize: 200000, ReservedOutputTokens: 20000,
	}
	engine := NewEngine(llm, "mock-model", executor, store, cfg)
	return engine, store
}

// --- Integration Tests ---

func TestIntegration_NativeToolUse_EndToEnd(t *testing.T) {
	llm := &integrationChatLLM{toolCall: true}
	engine, store := newIntegrationEngine(t, llm, 200)

	projectID, userID := uuid.New(), uuid.New()
	sessionID, err := engine.RunAsk(context.Background(), projectID, userID, "列出包结构", nil)
	if err != nil {
		t.Fatalf("RunAsk error: %v", err)
	}

	sess := waitForSessionStatus(t, store, sessionID, 10*time.Second, "success", "failed")
	if sess != "success" {
		t.Fatalf("session status: %s", sess)
	}

	s, _ := store.GetSession(sessionID)
	if !strings.Contains(s.Result, "分析报告") {
		t.Errorf("result should contain report")
	}
	if llm.calls != 2 {
		t.Errorf("LLM calls: got %d, want 2", llm.calls)
	}
	// Token tracking is internal to the loop's TokenTracker; session-level
	// aggregation depends on store.SetSuccess writing step-level totals.
	// We verify the loop tracked tokens via step count instead.
	if s.StepCount == 0 {
		t.Error("should have recorded steps")
	}
}

func TestIntegration_SystemPromptQuality(t *testing.T) {
	var capturedPrompt string
	llm := &integrationPromptCaptureChatLLM{captured: &capturedPrompt}
	engine, store := newIntegrationEngine(t, llm, 200)

	projectID, userID := uuid.New(), uuid.New()
	sessionID, _ := engine.RunAsk(context.Background(), projectID, userID, "test", nil)
	waitForSessionStatus(t, store, sessionID, 5*time.Second, "success", "failed")

	if capturedPrompt == "" {
		t.Fatal("system prompt not captured")
	}

	for _, keyword := range []string{"Code Scalpel", "工作方式", "推荐分析起点", "Markdown"} {
		if !strings.Contains(capturedPrompt, keyword) {
			t.Errorf("system prompt missing: %s", keyword)
		}
	}
	t.Logf("System prompt length: %d chars", len(capturedPrompt))
}

// integrationPromptCaptureChatLLM captures the system prompt via ChatComplete (native mode).
type integrationPromptCaptureChatLLM struct {
	captured *string
}

func (m *integrationPromptCaptureChatLLM) Name() string          { return "capture-chat" }
func (m *integrationPromptCaptureChatLLM) Available() bool       { return true }
func (m *integrationPromptCaptureChatLLM) SupportsToolUse() bool { return true }
func (m *integrationPromptCaptureChatLLM) Complete(_ context.Context, req CompletionRequest) (*CompletionResult, error) {
	return &CompletionResult{Content: "mock", PromptTokens: 100, CompletionTokens: 50}, nil
}
func (m *integrationPromptCaptureChatLLM) ChatComplete(_ context.Context, req ChatCompletionRequest) (*ChatCompletionResult, error) {
	// Capture from SystemPromptBlocks (preferred) or SystemPrompt (fallback)
	if len(req.SystemPromptBlocks) > 0 {
		var parts []string
		for _, b := range req.SystemPromptBlocks {
			parts = append(parts, b.Text)
		}
		*m.captured = strings.Join(parts, "\n\n")
	} else {
		*m.captured = req.SystemPrompt
	}
	return &ChatCompletionResult{
		Content:    []ContentBlock{{Type: "text", Text: "分析完成"}},
		StopReason: StopReasonEndTurn, PromptTokens: 100, CompletionTokens: 50,
	}, nil
}

func TestIntegration_ToolResultBudget(t *testing.T) {
	llm := &integrationChatLLM{toolCall: true}
	engine, store := newIntegrationEngine(t, llm, 100_000)

	projectID, userID := uuid.New(), uuid.New()
	sessionID, _ := engine.RunAsk(context.Background(), projectID, userID, "查询所有数据", nil)

	waitForSessionStatus(t, store, sessionID, 10*time.Second, "success", "failed")

	steps, _ := store.GetSteps(sessionID)
	for _, step := range steps {
		if step.StepType == "act" && len(step.ToolOutput) > 0 {
			if len(step.ToolOutput) > 60_000 {
				t.Errorf("tool output should be budget-managed, got %d chars", len(step.ToolOutput))
			}
			if strings.Contains(step.ToolOutput, "tool-result-preview") {
				t.Log("✅ Tool result preview applied")
			}
		}
	}
}

func TestIntegration_SSE_EventTypes(t *testing.T) {
	llm := &integrationChatLLM{toolCall: true}
	engine, _ := newIntegrationEngine(t, llm, 200)

	projectID, userID := uuid.New(), uuid.New()
	sessionID, _ := engine.RunAsk(context.Background(), projectID, userID, "test query", nil)

	ch := engine.SubscribeSession(sessionID)
	defer engine.UnsubscribeSession(sessionID, ch)

	eventTypes := make(map[string]int)
	timeout := time.After(10 * time.Second)
loop:
	for {
		select {
		case event, ok := <-ch:
			if !ok {
				break loop
			}
			eventTypes[event.Type]++
			if event.Type == "session_done" || event.Type == "error" {
				break loop
			}
		case <-timeout:
			break loop
		}
	}

	for _, e := range []string{"step_start", "step_complete", "text_delta", "session_done"} {
		if eventTypes[e] == 0 {
			t.Errorf("missing SSE event: %s (got: %v)", e, eventTypes)
		}
	}
	t.Logf("Events: %v", eventTypes)
}

func TestIntegration_HookDeny(t *testing.T) {
	hookMgr := NewHookManager()
	hookMgr.hooks[HookPreToolUse] = []HookConfig{
		{ToolName: "dangerous_cypher", Action: HookActionDeny, Message: "blocked"},
	}

	if err := hookMgr.RunHooks(HookPreToolUse, HookContext{ToolName: "list_packages"}); err != nil {
		t.Errorf("safe tool denied: %v", err)
	}
	if err := hookMgr.RunHooks(HookPreToolUse, HookContext{ToolName: "dangerous_cypher"}); err == nil {
		t.Error("dangerous tool should be denied")
	}
}

func TestIntegration_ContextWindowCompact(t *testing.T) {
	tracker := NewTokenTracker()
	cfg := DefaultContextWindowConfig()
	cfg.ContextWindowSize = 10000
	cfg.ReservedOutputTokens = 2000
	strategies := []CompactStrategy{
		&MicroCompactStrategy{FullKeepRounds: 1, OldMaxChars: 100},
		&TruncateStrategy{KeepRecent: 2, MaxChars: 100},
	}
	mgr := NewContextWindowManager(cfg, tracker, strategies)

	tracker.UpdateFromCounts(7500, 500)
	if action := mgr.ShouldCompact(); action != CompactBlocking {
		t.Errorf("at 100%% should be blocking, got %d", action)
	}

	messages := []Message{
		TextMessage(RoleUser, "query"),
		{Role: RoleAssistant, Content: []ContentBlock{{Type: "tool_use", ToolUseID: "t1", ToolName: "x", Input: json.RawMessage(`{}`)}}},
		{Role: RoleTool, Content: []ContentBlock{{Type: "tool_result", ToolUseIDRef: "t1", Content: strings.Repeat("x", 5000)}}},
		{Role: RoleAssistant, Content: []ContentBlock{{Type: "tool_use", ToolUseID: "t2", ToolName: "y", Input: json.RawMessage(`{}`)}}},
		{Role: RoleTool, Content: []ContentBlock{{Type: "tool_result", ToolUseIDRef: "t2", Content: strings.Repeat("y", 5000)}}},
		TextMessage(RoleAssistant, "final"),
	}

	_, result, err := mgr.RunCompact(context.Background(), messages)
	if err != nil {
		t.Fatalf("compact error: %v", err)
	}
	if result == nil {
		t.Fatal("compact should produce a result")
	}
	if result.AfterTokens >= result.BeforeTokens {
		t.Errorf("tokens: before=%d, after=%d", result.BeforeTokens, result.AfterTokens)
	}
	t.Logf("Compact: %s, %d → %d", result.Strategy, result.BeforeTokens, result.AfterTokens)
}
