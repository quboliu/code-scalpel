package agent

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func TestLoadCodyDisplayMessages_FlattensWithParity(t *testing.T) {
	db := newConversationTestDB(t)
	store := NewConversationStore(db)
	userID := uuid.New()

	conv, err := store.GetOrCreateConversation("cody", nil, userID)
	if err != nil {
		t.Fatalf("create conv: %v", err)
	}

	// A realistic Cody turn trajectory: user → assistant(intermediate prose +
	// tool_use) → tool_result → assistant(final prose). Display parity with BOTH the
	// legacy advisor_messages table AND the live stream = ONE user bubble + ONE
	// assistant bubble (the FINAL prose). Intermediate narration, tool_use, and
	// tool_result carriers must NOT surface as separate bubbles.
	if _, err := store.AppendMessage(conv.ID, RoleUser,
		[]ContentBlock{{Type: "text", Text: "ZodObject 是什么？"}}, nil, false, ""); err != nil {
		t.Fatalf("append user: %v", err)
	}
	// Intermediate-narration assistant turn (prose + tool_use): must collapse away.
	if _, err := store.AppendMessage(conv.ID, RoleAssistant,
		[]ContentBlock{
			{Type: "text", Text: "让我先查一下。"},
			{Type: "tool_use", ToolUseID: "t1", ToolName: "search", Input: json.RawMessage(`{}`)},
		}, nil, false, ""); err != nil {
		t.Fatalf("append intermediate assistant: %v", err)
	}
	// Tool result carriers persist under RoleTool (loop normalizes); must be skipped.
	if _, err := store.AppendMessage(conv.ID, RoleTool,
		[]ContentBlock{{Type: "tool_result", ToolUseIDRef: "t1", Content: "..."}}, nil, false, ""); err != nil {
		t.Fatalf("append tool_result: %v", err)
	}
	if _, err := store.AppendMessage(conv.ID, RoleAssistant,
		[]ContentBlock{{Type: "text", Text: "它是对象 schema 类。"}}, nil, false, ""); err != nil {
		t.Fatalf("append final: %v", err)
	}

	msgs, err := LoadCodyDisplayMessages(store, conv.ID)
	if err != nil {
		t.Fatalf("LoadCodyDisplayMessages: %v", err)
	}
	if len(msgs) != 2 {
		t.Fatalf("expected 2 display bubbles (user + assistant final), got %d: %+v", len(msgs), msgs)
	}
	if msgs[0].Role != "user" || msgs[0].Content != "ZodObject 是什么？" {
		t.Fatalf("bubble[0] mismatch: %+v", msgs[0])
	}
	if msgs[1].Role != "assistant" || msgs[1].Content != "它是对象 schema 类。" {
		t.Fatalf("bubble[1] mismatch: %+v", msgs[1])
	}
	// JSON-shape parity: id + conversation_id + created_at must be populated so the
	// frontend AdvisorMessage shape is preserved verbatim.
	if msgs[1].ID == uuid.Nil || msgs[1].ConversationID != conv.ID || msgs[1].CreatedAt.IsZero() {
		t.Fatalf("display row must carry id/conversation_id/created_at: %+v", msgs[1])
	}
}

func TestLoadCodyDisplayMessages_StripsComposerReferenceContext(t *testing.T) {
	db := newConversationTestDB(t)
	store := NewConversationStore(db)
	userID := uuid.New()

	conv, err := store.GetOrCreateConversation("cody", nil, userID)
	if err != nil {
		t.Fatalf("create conv: %v", err)
	}

	composed := strings.Join([]string{
		"【本轮引用的资源（@）】\n\n## [document] PostgreSQL 和 MySQL 的锁分别介绍和对比\nPostgreSQL 和 MySQL 正文不应进入用户气泡",
		"【用户问题】\n适合谁看",
	}, "\n\n")
	if _, err := store.AppendMessage(conv.ID, RoleUser,
		[]ContentBlock{{Type: "text", Text: composed}}, nil, false, ""); err != nil {
		t.Fatalf("append user: %v", err)
	}

	msgs, err := LoadCodyDisplayMessages(store, conv.ID)
	if err != nil {
		t.Fatalf("LoadCodyDisplayMessages: %v", err)
	}
	if len(msgs) != 1 {
		t.Fatalf("expected 1 display bubble, got %d: %+v", len(msgs), msgs)
	}
	if msgs[0].Content != "适合谁看" {
		t.Fatalf("user display content mismatch: %q", msgs[0].Content)
	}
	if strings.Contains(msgs[0].Content, "正文不应进入") || strings.Contains(msgs[0].Content, "本轮引用") {
		t.Fatalf("hydrated reference leaked into display content: %q", msgs[0].Content)
	}
	var meta displayMessageMetadata
	if err := json.Unmarshal([]byte(msgs[0].Metadata), &meta); err != nil {
		t.Fatalf("metadata json: %v", err)
	}
	if len(meta.References) != 1 || meta.References[0].Kind != "document" {
		t.Fatalf("reference metadata mismatch: %+v", meta.References)
	}
}

func TestLoadCodyDisplayMessages_EmptyForNoMessages(t *testing.T) {
	db := newConversationTestDB(t)
	store := NewConversationStore(db)
	userID := uuid.New()

	conv, err := store.GetOrCreateConversation("cody", nil, userID)
	if err != nil {
		t.Fatalf("create conv: %v", err)
	}
	msgs, err := LoadCodyDisplayMessages(store, conv.ID)
	if err != nil {
		t.Fatalf("LoadCodyDisplayMessages: %v", err)
	}
	if len(msgs) != 0 {
		t.Fatalf("expected 0 display bubbles for empty conversation, got %d", len(msgs))
	}

	// Unknown conversation id → empty slice, not error.
	if msgs, err := LoadCodyDisplayMessages(store, uuid.New()); err != nil || len(msgs) != 0 {
		t.Fatalf("unknown conversation should yield empty, no error: msgs=%d err=%v", len(msgs), err)
	}
}

func TestDisplayTextAndMetadataFromComposedQuery(t *testing.T) {
	in := strings.Join([]string{
		"【本轮命令指引（/architecture_review）】\n请审查 Seam",
		"【本轮引用的资源（@）】\n\n## [document] PostgreSQL 和 MySQL 的锁分别介绍和对比\n正文不应显示\n- [codeset] Demo（project_id=abc）—— 大资源，未 inline",
		"【用户问题】\n适合谁看",
	}, "\n\n")

	display, metadata := displayTextAndMetadataFromComposedQuery(in)
	if display != "适合谁看" {
		t.Fatalf("display text mismatch: %q", display)
	}
	if strings.Contains(display, "正文不应显示") || strings.Contains(display, "本轮引用") {
		t.Fatalf("display text should not include hydrated context: %q", display)
	}

	var meta displayMessageMetadata
	if err := json.Unmarshal([]byte(metadata), &meta); err != nil {
		t.Fatalf("metadata json: %v", err)
	}
	if meta.Command == nil || meta.Command.SkillSlug != "architecture_review" {
		t.Fatalf("command metadata mismatch: %+v", meta.Command)
	}
	if len(meta.References) != 2 {
		t.Fatalf("references count mismatch: %+v", meta.References)
	}
	if meta.References[0].Kind != "document" ||
		meta.References[0].Label != "PostgreSQL 和 MySQL 的锁分别介绍和对比" {
		t.Fatalf("document reference mismatch: %+v", meta.References[0])
	}
	if meta.References[1].Kind != "codeset" || meta.References[1].Label != "Demo" {
		t.Fatalf("codeset reference mismatch: %+v", meta.References[1])
	}
}

func TestDisplayTextAndMetadataFromComposedQuery_PlainTextUnchanged(t *testing.T) {
	in := "用户自己写了【用户问题】这几个字"
	display, metadata := displayTextAndMetadataFromComposedQuery(in)
	if display != in || metadata != "{}" {
		t.Fatalf("plain text should stay unchanged, got display=%q metadata=%q", display, metadata)
	}
}
