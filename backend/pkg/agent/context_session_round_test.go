package agent

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type contractProducerOutcome struct {
	result roundResult
	err    error
}

type contractOutcomeProducer struct {
	outcomes []contractProducerOutcome
	calls    int
	seenReq  []ChatCompletionRequest
}

func (p *contractOutcomeProducer) Produce(_ context.Context, _ uuid.UUID, req ChatCompletionRequest) (roundResult, error) {
	p.seenReq = append(p.seenReq, req)
	idx := p.calls
	if idx >= len(p.outcomes) {
		idx = len(p.outcomes) - 1
	}
	p.calls++
	return p.outcomes[idx].result, p.outcomes[idx].err
}

type contractContextManager struct {
	session *contractContextSession
	refs    []ConversationRef
}

func (m *contractContextManager) Open(_ context.Context, ref ConversationRef) (ContextSession, error) {
	m.refs = append(m.refs, ref)
	return m.session, nil
}

type contractPrepareFunc func(*contractContextSession, PromptEnvelope, int) (PreparedContext, error)

type contractContextSession struct {
	messages  []Message
	records   []TrajectoryEntry
	envelopes []PromptEnvelope
	prepareFn contractPrepareFunc
}

func (s *contractContextSession) Record(_ context.Context, entry TrajectoryEntry) error {
	s.records = append(s.records, entry)
	if entry.Message != nil {
		s.messages = append(s.messages, cloneMessage(*entry.Message))
	}
	return nil
}

func (s *contractContextSession) Prepare(_ context.Context, envelope PromptEnvelope) (PreparedContext, error) {
	call := len(s.envelopes)
	s.envelopes = append(s.envelopes, envelope)
	if s.prepareFn != nil {
		return s.prepareFn(s, envelope, call)
	}
	return contractPrepared(s, envelope, ContextPrepareUnchanged), nil
}

func contractPrepared(s *contractContextSession, envelope PromptEnvelope, action ContextPrepareAction) PreparedContext {
	req := envelope.Request
	req.Messages = cloneMessages(s.messages)
	return PreparedContext{
		Request: req,
		Report:  ContextPrepareReport{Action: action},
	}
}

func contractCompactedRequest(s *contractContextSession, envelope PromptEnvelope, keepFrom int) PreparedContext {
	req := envelope.Request
	req.Messages = []Message{TextMessage(RoleSystem, "contract summary of earlier complete turns")}
	req.Messages = append(req.Messages, cloneMessages(s.messages[keepFrom:])...)
	return PreparedContext{
		Request: req,
		Report: ContextPrepareReport{
			Action:       ContextPrepareCompacted,
			BeforeTokens: EstimateMessagesTokens(s.messages),
			AfterTokens:  EstimateMessagesTokens(req.Messages),
		},
	}
}

func (s *contractContextSession) providerFailures() int {
	n := 0
	for _, entry := range s.records {
		if entry.Failure != nil {
			n++
		}
	}
	return n
}

type contractFailingExecutor struct{}

func (contractFailingExecutor) ListTools() []string { return []string{"failing_read"} }

func (contractFailingExecutor) ListToolInfos() []ToolInfo {
	return []ToolInfo{{Name: "failing_read", Description: "contract fixture"}}
}

func (contractFailingExecutor) Execute(context.Context, string, string) (string, error) {
	return "", errors.New("contract tool failure")
}

type contractEnvelopeTool struct {
	description string
}

func (t contractEnvelopeTool) Name() string        { return "contract_envelope_read" }
func (t contractEnvelopeTool) Description() string { return t.description }
func (contractEnvelopeTool) Parameters() []ToolParam {
	return []ToolParam{{Name: "query", Type: "string", Required: true, Description: strings.Repeat("schema ", 300)}}
}
func (contractEnvelopeTool) IsReadOnly() bool              { return true }
func (contractEnvelopeTool) IsConcurrencySafe() bool       { return true }
func (contractEnvelopeTool) Category() ToolCategory        { return ToolCategoryGraph }
func (contractEnvelopeTool) Validate(map[string]any) error { return nil }
func (contractEnvelopeTool) Execute(context.Context, map[string]any) (any, error) {
	return map[string]any{"ok": true}, nil
}

type contractDeferredTool struct{ contractEnvelopeTool }

func (contractDeferredTool) Name() string       { return "deferred_file_read" }
func (contractDeferredTool) ShouldDefer() bool  { return true }
func (contractDeferredTool) SearchHint() string { return "files source read" }

func newContractLoop(
	t *testing.T,
	manager ContextManager,
	registry *ToolRegistry,
	executor ToolExecutor,
	cfg config.AgentConfig,
) (*AgentLoop, *SessionStore, *models.AgentSession) {
	t.Helper()
	store := newTestSessionStore(t)
	loop := NewAgentLoop(&mockChatLLM{}, "test-model", registry, executor, store, newBroadcaster(), manager, cfg)
	session := createTestSession(t, store)
	if err := store.SetRunning(session.ID); err != nil {
		t.Fatalf("set running: %v", err)
	}
	return loop, store, session
}

func requestContainsText(req ChatCompletionRequest, needle string) bool {
	for _, message := range req.Messages {
		for _, block := range message.Content {
			if strings.Contains(block.Text, needle) || strings.Contains(block.Content, needle) {
				return true
			}
		}
	}
	return false
}

func contractMessageIndex(messages []Message, needle string) int {
	for i, message := range messages {
		for _, block := range message.Content {
			if strings.Contains(block.Text, needle) || strings.Contains(block.Content, needle) {
				return i
			}
		}
	}
	return -1
}

func assertOrderedToolPairing(t *testing.T, messages []Message, wantIDs ...string) {
	t.Helper()
	var uses []string
	var results []string
	for _, message := range messages {
		for _, block := range message.Content {
			switch block.Type {
			case "tool_use":
				uses = append(uses, block.ToolUseID)
			case "tool_result":
				if message.Role != RoleTool {
					t.Errorf("tool_result %q carried by role %q, want %q", block.ToolUseIDRef, message.Role, RoleTool)
				}
				results = append(results, block.ToolUseIDRef)
			}
		}
	}
	if strings.Join(uses, ",") != strings.Join(wantIDs, ",") {
		t.Errorf("tool_use ids = %v, want %v", uses, wantIDs)
	}
	if strings.Join(results, ",") != strings.Join(wantIDs, ",") {
		t.Errorf("tool_result ids = %v, want %v", results, wantIDs)
	}
}

func TestRunNativeLoop_FirstRequestBudgetsFullPromptEnvelopeAndAutoCompacts(t *testing.T) {
	oldest := "oldest-sentinel " + strings.Repeat("A", 2800)
	contextSession := &contractContextSession{messages: []Message{
		TextMessage(RoleUser, oldest),
		TextMessage(RoleAssistant, strings.Repeat("B", 2800)),
	}}
	contextSession.prepareFn = func(s *contractContextSession, envelope PromptEnvelope, call int) (PreparedContext, error) {
		if call != 0 {
			t.Fatalf("unexpected Prepare call %d", call+1)
		}
		current := contractMessageIndex(s.messages, "current-query")
		if current < 0 {
			t.Fatal("current query was not recorded before first Prepare")
		}
		return contractCompactedRequest(s, envelope, current), nil
	}
	manager := &contractContextManager{session: contextSession}
	cfg := config.AgentConfig{
		MaxSteps:             4,
		StepTimeout:          time.Second,
		MaxTimeout:           10 * time.Second,
		ContextWindowSize:    3000,
		ReservedOutputTokens: 500,
	}
	registry := NewToolRegistry()
	registry.MustRegister(contractEnvelopeTool{description: strings.Repeat("tool description ", 300)})
	loop, store, run := newContractLoop(t, manager, registry, &mockExecutor{}, cfg)
	producer := &contractOutcomeProducer{outcomes: []contractProducerOutcome{{result: roundResult{
		Content:    []ContentBlock{{Type: "text", Text: "done"}},
		StopReason: StopReasonEndTurn,
	}}}}

	loop.runNativeLoop(context.Background(), producer, run.ID, run.ProjectID.String(), "current-query", map[string]string{
		"custom_prompt": strings.Repeat("custom instruction ", 300),
	})

	if len(manager.refs) != 1 {
		t.Errorf("ContextManager.Open calls = %d, want 1 per run", len(manager.refs))
	}
	if len(contextSession.envelopes) != 1 {
		t.Errorf("Prepare calls = %d, want 1", len(contextSession.envelopes))
	}
	if len(contextSession.envelopes) == 1 {
		envelope := contextSession.envelopes[0]
		if len(envelope.Request.SystemPromptBlocks) == 0 || len(envelope.Request.Tools) == 0 {
			t.Error("Prepare did not receive the full system/tools envelope")
		}
		if envelope.ContextLimit != cfg.ContextWindowSize || envelope.OutputReserve != cfg.ReservedOutputTokens {
			t.Errorf("Prepare budget = limit %d/reserve %d, want %d/%d", envelope.ContextLimit, envelope.OutputReserve, cfg.ContextWindowSize, cfg.ReservedOutputTokens)
		}
	}
	if producer.calls != 1 {
		t.Fatalf("provider calls = %d, want exactly 1 prepared request", producer.calls)
	}
	if len(producer.seenReq[0].SystemPromptBlocks) == 0 || len(producer.seenReq[0].Tools) == 0 {
		t.Fatal("prepared provider request lost system prompt blocks or tool definitions")
	}
	if requestContainsText(producer.seenReq[0], "oldest-sentinel") {
		t.Error("first provider request still contains compactable oldest turn")
	}
	if !requestContainsText(producer.seenReq[0], "current-query") {
		t.Error("first prepared request lost the current user query")
	}
	s, _ := store.GetSession(run.ID)
	if s.Status != models.AgentStatusSuccess {
		t.Errorf("session status = %s, want success", s.Status)
	}
}

func TestRunNativeLoop_MidTurnAutoCompactPreservesToolUseResultPair(t *testing.T) {
	contextSession := &contractContextSession{messages: []Message{
		TextMessage(RoleUser, "old-question "+strings.Repeat("Q", 1200)),
		TextMessage(RoleAssistant, "old-answer "+strings.Repeat("A", 1200)),
	}}
	contextSession.prepareFn = func(s *contractContextSession, envelope PromptEnvelope, call int) (PreparedContext, error) {
		if call == 0 {
			return contractPrepared(s, envelope, ContextPrepareUnchanged), nil
		}
		current := contractMessageIndex(s.messages, "current-query")
		if current < 0 {
			t.Fatal("current query missing at mid-turn Prepare")
		}
		return contractCompactedRequest(s, envelope, current), nil
	}
	manager := &contractContextManager{session: contextSession}
	cfg := config.AgentConfig{MaxSteps: 4, StepTimeout: time.Second, MaxTimeout: 10 * time.Second}
	loop, _, run := newContractLoop(t, manager, NewToolRegistry(), contractFailingExecutor{}, cfg)
	producer := &contractOutcomeProducer{outcomes: []contractProducerOutcome{
		{result: roundResult{
			Content: []ContentBlock{{
				Type: "tool_use", ToolUseID: "tu-mid-turn", ToolName: "failing_read", Input: json.RawMessage(`{"q":"x"}`),
			}},
			StopReason: StopReasonToolUse,
			Usage:      TokenUsage{InputTokens: 950},
		}},
		{result: roundResult{Content: []ContentBlock{{Type: "text", Text: "done"}}, StopReason: StopReasonEndTurn}},
	}}

	loop.runNativeLoop(context.Background(), producer, run.ID, run.ProjectID.String(), "current-query", nil)

	if producer.calls != 2 {
		t.Fatalf("provider calls = %d, want 2", producer.calls)
	}
	if len(contextSession.envelopes) != 2 {
		t.Errorf("Prepare calls = %d, want once before each provider call", len(contextSession.envelopes))
	}
	if requestContainsText(producer.seenReq[1], "old-question") {
		t.Error("mid-turn compacted request retained the replaced old turn")
	}
	assertOrderedToolPairing(t, producer.seenReq[1].Messages, "tu-mid-turn")
}

func TestRunNativeLoop_RegularContextOverflowCompactsAndRetriesOnce(t *testing.T) {
	contextSession := &contractContextSession{messages: []Message{
		TextMessage(RoleUser, "old-question "+strings.Repeat("Q", 1200)),
		TextMessage(RoleAssistant, "old-answer "+strings.Repeat("A", 1200)),
	}}
	contextSession.prepareFn = func(s *contractContextSession, envelope PromptEnvelope, call int) (PreparedContext, error) {
		if call == 0 {
			return contractPrepared(s, envelope, ContextPrepareUnchanged), nil
		}
		if s.providerFailures() != 1 {
			t.Fatalf("provider failures recorded before forced Prepare = %d, want 1", s.providerFailures())
		}
		current := contractMessageIndex(s.messages, "current-query")
		return contractCompactedRequest(s, envelope, current), nil
	}
	manager := &contractContextManager{session: contextSession}
	cfg := config.AgentConfig{MaxSteps: 1, StepTimeout: time.Second, MaxTimeout: 10 * time.Second}
	loop, store, run := newContractLoop(t, manager, NewToolRegistry(), &mockExecutor{}, cfg)
	producer := &contractOutcomeProducer{outcomes: []contractProducerOutcome{
		{err: errors.New("context_length_exceeded")},
		{result: roundResult{Content: []ContentBlock{{Type: "text", Text: "done"}}, StopReason: StopReasonEndTurn}},
	}}

	loop.runNativeLoop(context.Background(), producer, run.ID, run.ProjectID.String(), "current-query", nil)

	if producer.calls != 2 {
		t.Errorf("provider calls = %d, want one failed call plus one retry", producer.calls)
	}
	if len(contextSession.envelopes) != 2 {
		t.Errorf("Prepare calls = %d, want initial plus one forced preparation", len(contextSession.envelopes))
	}
	if contextSession.providerFailures() != 1 {
		t.Errorf("recorded provider failures = %d, want 1", contextSession.providerFailures())
	}
	if len(producer.seenReq) == 2 {
		before := EstimateMessagesTokens(producer.seenReq[0].Messages)
		after := EstimateMessagesTokens(producer.seenReq[1].Messages)
		if after >= before {
			t.Errorf("retry prompt did not make progress: before=%d after=%d", before, after)
		}
		if !requestContainsText(producer.seenReq[1], "current-query") {
			t.Error("retry lost the current user query")
		}
	}
	s, _ := store.GetSession(run.ID)
	if s.Status != models.AgentStatusSuccess || s.Result != "done" {
		t.Errorf("session = %s/%q, want success/done", s.Status, s.Result)
	}
}

func TestRunNativeLoop_ForcedCompactNoProgressDoesNotRetryProvider(t *testing.T) {
	contextSession := &contractContextSession{}
	contextSession.prepareFn = func(s *contractContextSession, envelope PromptEnvelope, call int) (PreparedContext, error) {
		if call == 0 {
			return contractPrepared(s, envelope, ContextPrepareUnchanged), nil
		}
		return PreparedContext{}, &BudgetExhaustedError{
			Reason:       "no progress",
			BeforeTokens: 100,
			AfterTokens:  100,
			Limit:        90,
		}
	}
	manager := &contractContextManager{session: contextSession}
	cfg := config.AgentConfig{MaxSteps: 4, StepTimeout: time.Second, MaxTimeout: 10 * time.Second}
	loop, store, run := newContractLoop(t, manager, NewToolRegistry(), &mockExecutor{}, cfg)
	producer := &contractOutcomeProducer{outcomes: []contractProducerOutcome{
		{err: errors.New("context_length_exceeded")},
		{result: roundResult{Content: []ContentBlock{{Type: "text", Text: "must-not-run"}}, StopReason: StopReasonEndTurn}},
	}}

	loop.runNativeLoop(context.Background(), producer, run.ID, run.ProjectID.String(), "current-query", nil)

	if producer.calls != 1 {
		t.Errorf("provider calls = %d, want 1 when forced preparation made no progress", producer.calls)
	}
	if len(contextSession.envelopes) != 2 {
		t.Errorf("Prepare calls = %d, want initial plus one forced preparation", len(contextSession.envelopes))
	}
	s, _ := store.GetSession(run.ID)
	if s.Status != models.AgentStatusFailed {
		t.Errorf("session status = %s, want failed ErrBudgetExhausted", s.Status)
	}
	errText := strings.ToLower(s.ErrorMsg)
	if !strings.Contains(errText, "budget") || !strings.Contains(errText, "progress") {
		t.Errorf("error = %q, want typed budget-exhausted/no-progress reason", s.ErrorMsg)
	}
}

func TestRunNativeLoop_ToolSearchRecordsPairedResultAndLoadsDefinitions(t *testing.T) {
	contextSession := &contractContextSession{}
	manager := &contractContextManager{session: contextSession}
	registry := NewToolRegistry()
	registry.MustRegister(contractDeferredTool{contractEnvelopeTool{description: "read source files"}})
	cfg := config.AgentConfig{MaxSteps: 3, StepTimeout: time.Second, MaxTimeout: 10 * time.Second}
	loop, _, run := newContractLoop(t, manager, registry, &mockExecutor{}, cfg)
	loop.featureFlags = NewFeatureFlags()
	loop.featureFlags.Set(FlagDeferredToolsEnabled, true)
	producer := &contractOutcomeProducer{outcomes: []contractProducerOutcome{
		{result: roundResult{
			Content: []ContentBlock{{
				Type: "tool_use", ToolUseID: "tu-search", ToolName: "tool_search", Input: json.RawMessage(`{"query":"files"}`),
			}},
			StopReason: StopReasonToolUse,
		}},
		{result: roundResult{Content: []ContentBlock{{Type: "text", Text: "done"}}, StopReason: StopReasonEndTurn}},
	}}

	loop.runNativeLoop(context.Background(), producer, run.ID, run.ProjectID.String(), "find source", nil)

	if producer.calls != 2 {
		t.Fatalf("provider calls = %d, want tool_search then final answer", producer.calls)
	}
	assertOrderedToolPairing(t, producer.seenReq[1].Messages, "tu-search")
	if !contractHasToolDefinition(producer.seenReq[0].Tools, "tool_search") {
		t.Fatal("initial request did not expose tool_search")
	}
	if contractHasToolDefinition(producer.seenReq[0].Tools, "deferred_file_read") {
		t.Fatal("initial request exposed a deferred definition")
	}
	if !contractHasToolDefinition(producer.seenReq[1].Tools, "deferred_file_read") {
		t.Fatal("request after tool_search did not load the discovered definition")
	}
}

func contractHasToolDefinition(definitions []ToolDefinition, name string) bool {
	for i := range definitions {
		if definitions[i].Name == name {
			return true
		}
	}
	return false
}
