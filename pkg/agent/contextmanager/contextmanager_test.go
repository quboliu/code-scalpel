package contextmanager

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// ---- helpers ----------------------------------------------------------------

func userText(s string) agent.Message {
	return agent.Message{Role: agent.RoleUser, Content: []agent.ContentBlock{{Type: "text", Text: s}}}
}

func assistantToolUse(id, name, input string) agent.Message {
	return agent.Message{Role: agent.RoleAssistant, Content: []agent.ContentBlock{
		{Type: "tool_use", ToolUseID: id, ToolName: name, Input: json.RawMessage(input)},
	}}
}

func toolResult(id, content string) agent.Message {
	// Tool results are delivered as a user-role message of tool_result blocks
	// (the Anthropic shape used by the loop, see loop.go RoleTool append).
	return agent.Message{Role: agent.RoleUser, Content: []agent.ContentBlock{
		agent.ToolResultBlock(id, content, false),
	}}
}

// collectToolUseIDs / collectToolResultRefs scan a windowed history for the
// tool_use ids present and the tool_result references present.
func collectToolUseIDs(msgs []agent.Message) map[string]bool {
	ids := map[string]bool{}
	for _, m := range msgs {
		for _, b := range m.Content {
			if b.Type == "tool_use" {
				ids[b.ToolUseID] = true
			}
		}
	}
	return ids
}

func collectToolResultRefs(msgs []agent.Message) map[string]bool {
	refs := map[string]bool{}
	for _, m := range msgs {
		for _, b := range m.Content {
			if b.Type == "tool_result" {
				refs[b.ToolUseIDRef] = true
			}
		}
	}
	return refs
}

// ---- EstimateTokens ---------------------------------------------------------

func TestEstimateTokens_GrowsWithContent(t *testing.T) {
	small := EstimateTokens([]agent.ContentBlock{{Type: "text", Text: "hi"}})
	big := EstimateTokens([]agent.ContentBlock{{Type: "text", Text: strings.Repeat("x", 4000)}})
	if small <= 0 {
		t.Fatalf("expected positive estimate for small block, got %d", small)
	}
	if big <= small {
		t.Fatalf("expected bigger content to estimate more tokens: small=%d big=%d", small, big)
	}
}

func TestEstimateTokens_PaddingOverEstimates(t *testing.T) {
	// 4:3 padding means the estimate should exceed the naive chars/3.5 floor.
	text := strings.Repeat("a", 3500)
	est := EstimateTokens([]agent.ContentBlock{{Type: "text", Text: text}})
	naive := int(float64(len(text)) / charsPerToken) // ~1000
	if est <= naive {
		t.Fatalf("expected padded estimate (%d) to exceed naive floor (%d)", est, naive)
	}
}

func TestEstimateTokens_CountsAllBlockKinds(t *testing.T) {
	blocks := []agent.ContentBlock{
		{Type: "tool_use", ToolName: "neo4j_query", Input: json.RawMessage(`{"q":"MATCH (n) RETURN n"}`)},
		agent.ToolResultBlock("tu_1", strings.Repeat("r", 200), false),
	}
	if got := EstimateTokens(blocks); got <= 0 {
		t.Fatalf("expected positive estimate for tool blocks, got %d", got)
	}
}

// ---- ToLLMMessages ----------------------------------------------------------

func TestToLLMMessages_RoundTripFidelity(t *testing.T) {
	original := [][]agent.ContentBlock{
		{{Type: "text", Text: "draw me a diagram"}},
		{{Type: "tool_use", ToolUseID: "tu_1", ToolName: "draw", Input: json.RawMessage(`{"kind":"flow"}`)}},
		{agent.ToolResultBlock("tu_1", "ok diagram drawn", false)},
		{{Type: "text", Text: "done"}},
	}
	roles := []string{"user", "assistant", "user", "assistant"}

	rows := make([]models.Message, len(original))
	for i, blocks := range original {
		raw, err := json.Marshal(blocks)
		if err != nil {
			t.Fatalf("marshal: %v", err)
		}
		rows[i] = models.Message{Role: roles[i], Content: string(raw)}
	}

	msgs := ToLLMMessages(rows)
	if len(msgs) != len(rows) {
		t.Fatalf("expected %d messages, got %d", len(rows), len(msgs))
	}
	for i := range msgs {
		if string(msgs[i].Role) != roles[i] {
			t.Errorf("row %d role: got %q want %q", i, msgs[i].Role, roles[i])
		}
		if len(msgs[i].Content) != len(original[i]) {
			t.Fatalf("row %d block count: got %d want %d", i, len(msgs[i].Content), len(original[i]))
		}
	}
	// Spot-check the tool_use input survives the round trip byte-for-byte.
	if got := string(msgs[1].Content[0].Input); got != `{"kind":"flow"}` {
		t.Errorf("tool_use input lost in round trip: %q", got)
	}
	// Spot-check the tool_result reference survives.
	if msgs[2].Content[0].ToolUseIDRef != "tu_1" {
		t.Errorf("tool_result ref lost: %q", msgs[2].Content[0].ToolUseIDRef)
	}
}

func TestToLLMMessages_SkipsCorruptRows(t *testing.T) {
	rows := []models.Message{
		{Role: "user", Content: `[{"type":"text","text":"ok"}]`},
		{Role: "assistant", Content: `{not valid json`},
		{Role: "user", Content: `[{"type":"text","text":"after"}]`},
	}
	msgs := ToLLMMessages(rows)
	if len(msgs) != 2 {
		t.Fatalf("expected corrupt row skipped (2 left), got %d", len(msgs))
	}
}

func TestToLLMMessages_EmptyContent(t *testing.T) {
	rows := []models.Message{{Role: "user", Content: ""}}
	msgs := ToLLMMessages(rows)
	if len(msgs) != 1 || len(msgs[0].Content) != 0 {
		t.Fatalf("expected one message with zero blocks, got %+v", msgs)
	}
}

// ---- WindowToBudget: the load-bearing invariant -----------------------------

// buildHistory builds N complete tool-using turn groups. Each group is:
//
//	user(prompt) → assistant(tool_use) → user(tool_result) → assistant(text)
func buildHistory(n int, textLen int) []agent.Message {
	var h []agent.Message
	for i := 0; i < n; i++ {
		id := "tu_" + string(rune('A'+i))
		h = append(h,
			userText(strings.Repeat("q", textLen)),
			assistantToolUse(id, "neo4j_query", `{"q":"MATCH (n) RETURN n"}`),
			toolResult(id, strings.Repeat("r", textLen)),
			agent.Message{Role: agent.RoleAssistant, Content: []agent.ContentBlock{{Type: "text", Text: strings.Repeat("a", textLen)}}},
		)
	}
	return h
}

// TestWindowToBudget_NeverSplitsToolPairing is the core ADR §二 invariant test:
// after windowing an over-budget history, every tool_result kept must have its
// tool_use kept, and every tool_use kept must have its tool_result kept.
func TestWindowToBudget_NeverSplitsToolPairing(t *testing.T) {
	history := buildHistory(8, 1200) // 8 tool-using turns, well over budget below

	// A tight budget that forces dropping several oldest groups.
	full := 0
	for _, m := range history {
		full += estimateMessageTokens(m)
	}
	budget := Budget{ContextLimit: full / 3, OutputReserve: 0, CompactBuffer: 0}

	windowed := WindowToBudget(history, budget)

	if len(windowed) == 0 {
		t.Fatal("windowing dropped everything; expected at least the most recent group")
	}
	if len(windowed) >= len(history) {
		t.Fatalf("expected windowing to drop some groups: kept %d of %d", len(windowed), len(history))
	}

	uses := collectToolUseIDs(windowed)
	refs := collectToolResultRefs(windowed)

	// No orphan tool_result (a result whose tool_use was dropped).
	for ref := range refs {
		if !uses[ref] {
			t.Errorf("orphan tool_result for %q: tool_use was split away", ref)
		}
	}
	// No tool_use whose result was dropped.
	for id := range uses {
		if !refs[id] {
			t.Errorf("tool_use %q lost its tool_result", id)
		}
	}
}

// TestWindowToBudget_TruncatesAtGroupBoundary asserts the kept history begins
// at a fresh user turn (not mid-turn, e.g. starting at an assistant tool_use or
// a dangling tool_result).
func TestWindowToBudget_TruncatesAtGroupBoundary(t *testing.T) {
	history := buildHistory(6, 1000)
	full := 0
	for _, m := range history {
		full += estimateMessageTokens(m)
	}
	budget := Budget{ContextLimit: full / 2, OutputReserve: 0, CompactBuffer: 0}

	windowed := WindowToBudget(history, budget)
	if len(windowed) == 0 {
		t.Fatal("expected non-empty window")
	}
	first := windowed[0]
	if !startsNewTurn(first) {
		t.Fatalf("windowed history must start at a fresh user turn, got role=%q firstBlockType=%q",
			first.Role, blockType(first))
	}
}

func blockType(m agent.Message) string {
	if len(m.Content) == 0 {
		return "(none)"
	}
	return m.Content[0].Type
}

// TestWindowToBudget_KeepsAllWhenUnderBudget: a history that fits is returned
// untouched.
func TestWindowToBudget_KeepsAllWhenUnderBudget(t *testing.T) {
	history := buildHistory(3, 50)
	budget := Budget{ContextLimit: 1_000_000, OutputReserve: 0, CompactBuffer: 0}
	windowed := WindowToBudget(history, budget)
	if len(windowed) != len(history) {
		t.Fatalf("under-budget history should be kept whole: got %d want %d", len(windowed), len(history))
	}
}

// TestWindowToBudget_KeepsAtLeastMostRecentGroup: even when a single most-recent
// group exceeds the threshold, that group is kept whole (never returns empty,
// never strands its tool_result).
func TestWindowToBudget_KeepsAtLeastMostRecentGroup(t *testing.T) {
	history := buildHistory(4, 2000)
	// Threshold smaller than even one group.
	budget := Budget{ContextLimit: 10, OutputReserve: 0, CompactBuffer: 0}
	windowed := WindowToBudget(history, budget)
	if len(windowed) == 0 {
		t.Fatal("must keep at least the most recent group, got empty")
	}
	// The kept slice must still be a coherent group: starts at a user turn and
	// has no orphan tool pairing.
	if !startsNewTurn(windowed[0]) {
		t.Errorf("kept group must start at a user turn")
	}
	uses := collectToolUseIDs(windowed)
	refs := collectToolResultRefs(windowed)
	for ref := range refs {
		if !uses[ref] {
			t.Errorf("orphan tool_result %q in last-group fallback", ref)
		}
	}
}

func TestWindowToBudget_Empty(t *testing.T) {
	if got := WindowToBudget(nil, Budget{ContextLimit: 100}); len(got) != 0 {
		t.Fatalf("expected empty for nil history, got %d", len(got))
	}
}

func TestBudgetThreshold(t *testing.T) {
	b := Budget{ContextLimit: 200000, OutputReserve: 8192, CompactBuffer: 25000}
	if got := b.Threshold(); got != 200000-8192-25000 {
		t.Fatalf("threshold: got %d", got)
	}
	// Negative clamps to zero.
	if got := (Budget{ContextLimit: 10, OutputReserve: 100}).Threshold(); got != 0 {
		t.Fatalf("expected clamp to 0, got %d", got)
	}
}
