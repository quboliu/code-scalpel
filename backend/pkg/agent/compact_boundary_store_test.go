package agent

import (
	"encoding/json"
	"testing"

	"github.com/google/uuid"
)

// TestCompactBoundaryPersistsAndResumes is the Phase 2 boundary 落库 round-trip
// against the REAL ConversationStore (in-memory SQLite). It proves the compact
// boundary marker survives storage with its summary text + metadata intact, and
// that the kept-recent suffix preserves tool_use↔tool_result pairing (ADR 0016 §二).
//
// The boundary message is built literally here (a Role=system message with a
// compact_boundary block) rather than importing the contextmanager subpackage,
// which would form an import cycle (contextmanager imports pkg/agent). The slicing
// + replay-rewrite helpers are exhaustively tested in the contextmanager package
// itself, where there is no cycle.
func TestCompactBoundaryPersistsAndResumes(t *testing.T) {
	db := newConversationTestDB(t)
	store := NewConversationStore(db)
	userID := uuid.New()

	conv, err := store.GetOrCreateConversation("global", nil, userID)
	if err != nil {
		t.Fatalf("create conv: %v", err)
	}

	// Older turn group that will be "summarized away" — a real tool-using turn.
	if _, err := store.AppendMessage(conv.ID, RoleUser,
		[]ContentBlock{{Type: "text", Text: "画一张架构图"}}, nil, false, ""); err != nil {
		t.Fatalf("append older user: %v", err)
	}
	if _, err := store.AppendMessage(conv.ID, RoleAssistant,
		[]ContentBlock{{Type: "tool_use", ToolUseID: "tu_old", ToolName: "draw", Input: json.RawMessage(`{"k":"flow"}`)}},
		nil, false, ""); err != nil {
		t.Fatalf("append older assistant: %v", err)
	}
	if _, err := store.AppendMessage(conv.ID, RoleTool,
		[]ContentBlock{ToolResultBlock("tu_old", "图已绘制", false)}, nil, false, ""); err != nil {
		t.Fatalf("append older tool result: %v", err)
	}

	// Boundary marker — the unit Phase 2 persists after summarizing the prefix. Built
	// literally to mirror contextmanager.NewBoundaryMessage's shape.
	metaJSON := `{"type":"auto","pre_compact_tokens":123,"summarized_groups":1}`
	boundaryBlocks := []ContentBlock{{Type: "compact_boundary", Text: "摘要：用户要求画架构图，已用 draw 工具完成。", Content: metaJSON}}
	if _, err := store.AppendMessage(conv.ID, RoleSystem, boundaryBlocks, nil, false, ""); err != nil {
		t.Fatalf("append boundary: %v", err)
	}

	// Recent turn group kept verbatim AFTER the boundary, also tool-using.
	if _, err := store.AppendMessage(conv.ID, RoleUser,
		[]ContentBlock{{Type: "text", Text: "再加一个缓存层"}}, nil, false, ""); err != nil {
		t.Fatalf("append recent user: %v", err)
	}
	if _, err := store.AppendMessage(conv.ID, RoleAssistant,
		[]ContentBlock{{Type: "tool_use", ToolUseID: "tu_new", ToolName: "draw", Input: json.RawMessage(`{"k":"flow"}`)}},
		nil, false, ""); err != nil {
		t.Fatalf("append recent assistant: %v", err)
	}
	if _, err := store.AppendMessage(conv.ID, RoleTool,
		[]ContentBlock{ToolResultBlock("tu_new", "已加缓存层", false)}, nil, false, ""); err != nil {
		t.Fatalf("append recent tool result: %v", err)
	}

	// --- Simulate a fresh process: reload from the store. ---
	loaded, err := store.LoadHistory(conv.ID)
	if err != nil {
		t.Fatalf("load history: %v", err)
	}
	if len(loaded) != 7 {
		t.Fatalf("expected 7 persisted messages, got %d", len(loaded))
	}

	// The boundary survived storage as a system compact_boundary message.
	boundaryIdx := -1
	for i, m := range loaded {
		if m.Role == RoleSystem && len(m.Content) > 0 && m.Content[0].Type == "compact_boundary" {
			boundaryIdx = i
		}
	}
	if boundaryIdx < 0 {
		t.Fatal("compact boundary did not survive storage round-trip")
	}
	bb := loaded[boundaryIdx].Content[0]
	if bb.Text == "" {
		t.Fatal("boundary summary text lost in storage")
	}
	var meta struct {
		Type             string `json:"type"`
		PreCompactTokens int    `json:"pre_compact_tokens"`
		SummarizedGroups int    `json:"summarized_groups"`
	}
	if err := json.Unmarshal([]byte(bb.Content), &meta); err != nil {
		t.Fatalf("boundary metadata not valid JSON after round-trip: %v", err)
	}
	if meta.SummarizedGroups != 1 || meta.PreCompactTokens != 123 || meta.Type != "auto" {
		t.Fatalf("boundary metadata corrupted: %+v", meta)
	}

	// --- The kept-recent suffix (after the boundary) has no orphan tool pairing. ---
	suffix := loaded[boundaryIdx:]
	uses, refs := map[string]bool{}, map[string]bool{}
	for _, m := range suffix {
		for _, b := range m.Content {
			switch b.Type {
			case "tool_use":
				uses[b.ToolUseID] = true
			case "tool_result":
				refs[b.ToolUseIDRef] = true
			}
		}
	}
	if !uses["tu_new"] || !refs["tu_new"] {
		t.Error("kept-recent tool turn must keep both tool_use and tool_result (no orphan)")
	}

	// The tool_result carrier in the recent group must replay as RoleTool (not the
	// stored RoleUser) — the LoadHistory pairing-integrity remap (ADR 0016 §二).
	sawToolRole := false
	for _, m := range suffix {
		if m.Role == RoleTool {
			sawToolRole = true
		}
	}
	if !sawToolRole {
		t.Error("tool_result carrier must replay as RoleTool to keep OpenAI pairing valid")
	}
}
