package contextmanager

import (
	"context"
	"encoding/json"
	"errors"
	"reflect"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

func TestContextSessionPrepare_ReservesRequestMaxTokens(t *testing.T) {
	manager := NewManager(Options{
		ContextLimit:  100,
		OutputReserve: 10,
		CountPrompt: func(agent.ChatCompletionRequest) int {
			return 60
		},
	})
	session, err := manager.Open(context.Background(), agent.ConversationRef{RunID: uuid.New()})
	if err != nil {
		t.Fatalf("open context session: %v", err)
	}
	contractRecordMessage(t, session, agent.TextMessage(agent.RoleUser, "query"))

	_, err = session.Prepare(context.Background(), agent.PromptEnvelope{
		Request: agent.ChatCompletionRequest{MaxTokens: 50},
	})
	if !errors.Is(err, agent.ErrBudgetExhausted) {
		t.Fatalf("Prepare error = %v, want ErrBudgetExhausted because MaxTokens exceeds configured reserve", err)
	}
}

func TestContextSessionPrepare_SoftLimitTriggersButHardLimitDecides(t *testing.T) {
	manager := NewManager(Options{
		ContextLimit: 100,
		Summarize: func(context.Context, []agent.Message) (string, error) {
			return "strictly smaller summary", nil
		},
		CountPrompt: func(req agent.ChatCompletionRequest) int {
			if contractRequestContains(req, "strictly smaller summary") {
				return 92
			}
			return 95
		},
	})
	session, err := manager.Open(context.Background(), agent.ConversationRef{RunID: uuid.New()})
	if err != nil {
		t.Fatalf("open context session: %v", err)
	}
	contractRecordMessage(t, session, agent.TextMessage(agent.RoleUser, "old query"))
	contractRecordMessage(t, session, agent.TextMessage(agent.RoleAssistant, "old answer"))
	contractRecordMessage(t, session, agent.TextMessage(agent.RoleUser, "current query"))

	prepared, err := session.Prepare(context.Background(), agent.PromptEnvelope{})
	if err != nil {
		t.Fatalf("Prepare rejected strict progress below hard limit: %v", err)
	}
	if prepared.Report.AfterTokens != 92 || prepared.Report.SoftLimit != 90 || prepared.Report.HardLimit != 100 {
		t.Fatalf("report = %+v, want after=92 soft=90 hard=100", prepared.Report)
	}
}

func TestContextSessionPrepare_PreservesLoneCurrentQueryBelowHardLimit(t *testing.T) {
	summarizeCalls := 0
	manager := NewManager(Options{
		ContextLimit: 100,
		Summarize: func(context.Context, []agent.Message) (string, error) {
			summarizeCalls++
			return "summary", nil
		},
		CountPrompt: func(agent.ChatCompletionRequest) int { return 95 },
	})
	session, err := manager.Open(context.Background(), agent.ConversationRef{RunID: uuid.New()})
	if err != nil {
		t.Fatalf("open context session: %v", err)
	}
	contractRecordMessage(t, session, agent.TextMessage(agent.RoleUser, "verbatim current query"))

	prepared, err := session.Prepare(context.Background(), agent.PromptEnvelope{})
	if err != nil {
		t.Fatalf("Prepare: %v", err)
	}
	if summarizeCalls != 0 {
		t.Fatalf("summarizer calls = %d, want 0 without older history", summarizeCalls)
	}
	if !contractRequestContains(prepared.Request, "verbatim current query") {
		t.Fatal("prepared request did not preserve the lone current query")
	}
}

func TestContextSessionPrepare_BudgetsFullPromptEnvelopeBeforeFirstProviderCall(t *testing.T) {
	ctx := context.Background()
	var counted []agent.ChatCompletionRequest
	summarizeCalls := 0
	manager := NewManager(Options{
		ContextLimit:  115,
		OutputReserve: 20,
		Summarize: func(_ context.Context, history []agent.Message) (string, error) {
			summarizeCalls++
			if len(history) == 0 {
				t.Error("summarizer received no complete older turns")
			}
			return "contract summary", nil
		},
		CountPrompt: func(req agent.ChatCompletionRequest) int {
			counted = append(counted, cloneContractRequest(req))
			return contractPromptTokens(req)
		},
	})
	session, err := manager.Open(ctx, agent.ConversationRef{RunID: uuid.New()})
	if err != nil {
		t.Fatalf("open context session: %v", err)
	}

	for turn := 0; turn < 6; turn++ {
		userText := strings.Repeat("u", 600)
		if turn == 0 {
			userText = "oldest-sentinel " + userText
		}
		contractRecordMessage(t, session, agent.TextMessage(agent.RoleUser, userText))
		contractRecordMessage(t, session, agent.TextMessage(agent.RoleAssistant, strings.Repeat("a", 600)))
	}
	contractRecordMessage(t, session, agent.TextMessage(agent.RoleUser, "current-query "+strings.Repeat("q", 600)))

	envelope := agent.PromptEnvelope{
		Request: agent.ChatCompletionRequest{
			Model: "contract-model",
			SystemPromptBlocks: []agent.SystemPromptBlock{{
				Text: strings.Repeat("system", 170),
			}},
			Tools: []agent.ToolDefinition{{
				Name:        "contract_read",
				Description: strings.Repeat("tool", 250),
				InputSchema: map[string]any{"type": "object", "properties": map[string]any{"q": map[string]any{"type": "string"}}},
			}},
		},
		Provider:      "contract-provider",
		ContextLimit:  115,
		OutputReserve: 20,
	}
	prepared, err := session.Prepare(ctx, envelope)
	if err != nil {
		t.Fatalf("prepare: %v", err)
	}

	if summarizeCalls != 1 {
		t.Errorf("summarizer calls = %d, want 1", summarizeCalls)
	}
	if prepared.Report.Action != agent.ContextPrepareCompacted {
		t.Errorf("prepare action = %q, want %q", prepared.Report.Action, agent.ContextPrepareCompacted)
	}
	if len(counted) == 0 {
		t.Fatal("CountPrompt was never called")
	}
	full := counted[0]
	if len(full.SystemPromptBlocks) != 1 || len(full.Tools) != 1 || len(full.Messages) != 13 {
		t.Fatalf("first count omitted envelope inputs: system=%d tools=%d messages=%d", len(full.SystemPromptBlocks), len(full.Tools), len(full.Messages))
	}
	if contractPromptTokens(full)+envelope.OutputReserve <= envelope.ContextLimit {
		t.Fatalf("fixture invalid: full envelope is not over budget: prompt=%d reserve=%d limit=%d", contractPromptTokens(full), envelope.OutputReserve, envelope.ContextLimit)
	}
	if contractPromptTokens(prepared.Request)+envelope.OutputReserve > envelope.ContextLimit {
		t.Errorf("prepared envelope remains over hard budget: prompt=%d reserve=%d limit=%d", contractPromptTokens(prepared.Request), envelope.OutputReserve, envelope.ContextLimit)
	}
	if contractRequestContains(prepared.Request, "oldest-sentinel") {
		t.Error("prepared request retained the summarized oldest turn")
	}
	if !contractRequestContains(prepared.Request, "current-query") {
		t.Error("prepared request lost the current user query")
	}
	if !reflect.DeepEqual(prepared.Request.SystemPromptBlocks, envelope.Request.SystemPromptBlocks) {
		t.Error("system prompt blocks changed during history compaction")
	}
	if !reflect.DeepEqual(prepared.Request.Tools, envelope.Request.Tools) {
		t.Error("tool definitions changed during history compaction")
	}
}

func TestContextSessionPrepare_PreservesBatchToolPairingDuringRefetchableReduction(t *testing.T) {
	ctx := context.Background()
	refetchablePayload := strings.Repeat("read-result-", 1200)
	writePayload := strings.Repeat("write-receipt-", 10)
	errorPayload := strings.Repeat("diagnostic-", 12)
	summarizeCalls := 0
	manager := NewManager(Options{
		ContextLimit:  150,
		OutputReserve: 20,
		Summarize: func(context.Context, []agent.Message) (string, error) {
			summarizeCalls++
			return "must not summarize", nil
		},
		CountPrompt: contractPromptTokens,
	})
	session, err := manager.Open(ctx, agent.ConversationRef{RunID: uuid.New()})
	if err != nil {
		t.Fatalf("open context session: %v", err)
	}

	assistantBatch := agent.Message{Role: agent.RoleAssistant, Content: []agent.ContentBlock{
		{Type: "tool_use", ToolUseID: "tu-read", ToolName: "contract_refetchable_read"},
		{Type: "tool_use", ToolUseID: "tu-write", ToolName: "save_diagram"},
		{Type: "tool_use", ToolUseID: "tu-error", ToolName: "unknown_read"},
		{Type: "tool_use", ToolUseID: "tu-empty", ToolName: "unknown_read"},
	}}
	toolCarrier := agent.Message{Role: agent.RoleTool, Content: []agent.ContentBlock{
		{Type: "tool_result", ToolUseIDRef: "tu-read", Content: refetchablePayload},
		{Type: "tool_result", ToolUseIDRef: "tu-write", Content: writePayload},
		{Type: "tool_result", ToolUseIDRef: "tu-error", Content: errorPayload, IsError: true},
		{Type: "tool_result", ToolUseIDRef: "tu-empty", Content: ""},
	}}
	contractRecordMessage(t, session, agent.TextMessage(agent.RoleUser, "batch question"))
	contractRecordMessage(t, session, assistantBatch)
	contractRecordMessage(t, session, toolCarrier)
	contractRecordMessage(t, session, agent.TextMessage(agent.RoleAssistant, "batch answer"))
	for turn := 0; turn < 4; turn++ {
		contractRecordMessage(t, session, agent.TextMessage(agent.RoleUser, "later question"))
		contractRecordMessage(t, session, agent.TextMessage(agent.RoleAssistant, "later answer"))
	}
	contractRecordMessage(t, session, agent.TextMessage(agent.RoleUser, "current-query"))

	envelope := agent.PromptEnvelope{
		Request: agent.ChatCompletionRequest{
			Model:              "contract-model",
			SystemPromptBlocks: []agent.SystemPromptBlock{{Text: "system"}},
		},
		Provider:         "contract-provider",
		ContextLimit:     150,
		OutputReserve:    20,
		RefetchableTools: map[string]bool{"contract_refetchable_read": true},
	}
	prepared, err := session.Prepare(ctx, envelope)
	if err != nil {
		t.Fatalf("prepare: %v", err)
	}

	if summarizeCalls != 0 {
		t.Errorf("summarizer calls = %d, want 0 when refetchable reduction is sufficient", summarizeCalls)
	}
	if prepared.Report.Action != agent.ContextPrepareReduced {
		t.Errorf("prepare action = %q, want %q", prepared.Report.Action, agent.ContextPrepareReduced)
	}
	useMessage, resultMessage := contractFindBatch(t, prepared.Request.Messages, "tu-read")
	assertContractBatchPairing(t, useMessage, resultMessage, []string{"tu-read", "tu-write", "tu-error", "tu-empty"})
	results := resultMessage.Content
	if results[0].ToolUseIDRef != "tu-read" || len(results[0].Content) >= len(refetchablePayload) {
		t.Errorf("refetchable result was not reduced in place: id=%q len=%d", results[0].ToolUseIDRef, len(results[0].Content))
	}
	if !strings.Contains(strings.ToLower(results[0].Content), "refetch") && !strings.Contains(results[0].Content, "重新查询") {
		t.Errorf("refetchable result lacks an explicit re-query marker: %q", results[0].Content)
	}
	if results[0].IsError {
		t.Error("successful refetchable result changed status to error")
	}
	if results[1].ToolUseIDRef != "tu-write" || results[1].Content != writePayload || results[1].IsError {
		t.Error("successful write result must remain bit-for-bit intact")
	}
	if !reflect.DeepEqual(results[2], toolCarrier.Content[2]) {
		t.Error("error result must remain bit-for-bit intact")
	}
	if !reflect.DeepEqual(results[3], toolCarrier.Content[3]) {
		t.Error("empty/unknown result must remain bit-for-bit intact")
	}
	if contractPromptTokens(prepared.Request)+envelope.OutputReserve > envelope.ContextLimit {
		t.Error("refetchable reduction did not bring the full envelope under budget")
	}
}

func contractRecordMessage(t *testing.T, session agent.ContextSession, message agent.Message) {
	t.Helper()
	if err := session.Record(context.Background(), agent.TrajectoryEntry{Message: &message}); err != nil {
		t.Fatalf("record %s message: %v", message.Role, err)
	}
}

func contractPromptTokens(req agent.ChatCompletionRequest) int {
	chars := len(req.SystemPrompt)
	for _, block := range req.SystemPromptBlocks {
		chars += len(block.Text)
	}
	if raw, err := json.Marshal(req.Tools); err == nil {
		chars += len(raw)
	}
	for _, message := range req.Messages {
		chars += 20
		for _, block := range message.Content {
			chars += len(block.Text) + len(block.ToolName) + len(block.ToolUseID) + len(block.ToolUseIDRef) + len(block.Content) + len(block.Input)
		}
	}
	if chars == 0 {
		return 0
	}
	return (chars + 99) / 100
}

func cloneContractRequest(req agent.ChatCompletionRequest) agent.ChatCompletionRequest {
	raw, _ := json.Marshal(req)
	var clone agent.ChatCompletionRequest
	_ = json.Unmarshal(raw, &clone)
	return clone
}

func contractRequestContains(req agent.ChatCompletionRequest, needle string) bool {
	for _, message := range req.Messages {
		for _, block := range message.Content {
			if strings.Contains(block.Text, needle) || strings.Contains(block.Content, needle) {
				return true
			}
		}
	}
	return false
}

func contractFindBatch(t *testing.T, messages []agent.Message, toolUseID string) (agent.Message, agent.Message) {
	t.Helper()
	for i := 0; i+1 < len(messages); i++ {
		for _, block := range messages[i].Content {
			if block.Type == "tool_use" && block.ToolUseID == toolUseID {
				if messages[i].Role != agent.RoleAssistant || messages[i+1].Role != agent.RoleTool {
					t.Fatalf("batch roles = %q/%q, want assistant/tool", messages[i].Role, messages[i+1].Role)
				}
				return messages[i], messages[i+1]
			}
		}
	}
	t.Fatalf("tool batch containing %q not found", toolUseID)
	return agent.Message{}, agent.Message{}
}

func assertContractBatchPairing(t *testing.T, useMessage, resultMessage agent.Message, want []string) {
	t.Helper()
	var uses []string
	for _, block := range useMessage.Content {
		if block.Type == "tool_use" {
			uses = append(uses, block.ToolUseID)
		}
	}
	var results []string
	for _, block := range resultMessage.Content {
		if block.Type == "tool_result" {
			results = append(results, block.ToolUseIDRef)
		}
	}
	if !reflect.DeepEqual(uses, want) {
		t.Errorf("tool_use order = %v, want %v", uses, want)
	}
	if !reflect.DeepEqual(results, want) {
		t.Errorf("tool_result order = %v, want %v", results, want)
	}
}
