package agent

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// newConversationTestDB creates an in-memory SQLite database with the unified
// conversation tables created via raw DDL. We avoid AutoMigrate because the
// models carry PostgreSQL-specific defaults (gen_random_uuid) and a FK to User;
// the raw DDL mirrors the model columns (see internal/models/conversation.go).
func newConversationTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		DisableForeignKeyConstraintWhenMigrating: true,
	})
	if err != nil {
		t.Fatalf("open test db: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("get sql db: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)

	// Generate UUIDs before create, since SQLite lacks gen_random_uuid().
	db.Callback().Create().Before("gorm:create").Register("generate_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			idField := tx.Statement.ReflectValue.FieldByName("ID")
			if idField.IsValid() && idField.Type() == reflect.TypeOf(uuid.UUID{}) {
				if idField.Interface().(uuid.UUID) == uuid.Nil {
					idField.Set(reflect.ValueOf(uuid.New()))
				}
			}
		}
	})

	for _, ddl := range []string{
		`CREATE TABLE IF NOT EXISTS conversations (
			id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			surface TEXT NOT NULL DEFAULT '',
			entity_id TEXT,
			title TEXT DEFAULT '',
			leaf_id TEXT,
			last_message_at DATETIME,
			created_at DATETIME,
			updated_at DATETIME
		)`,
		`CREATE TABLE IF NOT EXISTS conversation_messages (
			id TEXT PRIMARY KEY,
			conversation_id TEXT NOT NULL,
			parent_id TEXT,
			role TEXT NOT NULL DEFAULT '',
			content BLOB,
			is_sidechain INTEGER NOT NULL DEFAULT 0,
			agent_id TEXT DEFAULT '',
			created_at DATETIME
		)`,
	} {
		if err := db.Exec(ddl).Error; err != nil {
			t.Fatalf("create table: %v", err)
		}
	}
	return db
}

func TestGetOrCreateConversationByID_IdentityKeyed(t *testing.T) {
	db := newConversationTestDB(t)
	store := NewConversationStore(db)
	userID := uuid.New()

	// Two DISTINCT thread ids under the SAME {surface,entity,user} scope must yield
	// two DISTINCT rows — the bug we guard against is scope-collapsing them into one
	// (e.g. all of a user's Cody threads merging). entity=nil mimics global Cody.
	id1, id2 := uuid.New(), uuid.New()
	a, err := store.GetOrCreateConversationByID(id1, "cody", nil, userID)
	if err != nil {
		t.Fatalf("create id1: %v", err)
	}
	if a.ID != id1 {
		t.Fatalf("expected conversation id %s (1:1 with thread id), got %s", id1, a.ID)
	}
	b, err := store.GetOrCreateConversationByID(id2, "cody", nil, userID)
	if err != nil {
		t.Fatalf("create id2: %v", err)
	}
	if b.ID == a.ID {
		t.Fatalf("distinct thread ids must NOT collapse into one conversation (scope-collapse bug)")
	}

	// Same id reused → same row (per-thread continuity across turns).
	again, err := store.GetOrCreateConversationByID(id1, "cody", nil, userID)
	if err != nil {
		t.Fatalf("reuse id1: %v", err)
	}
	if again.ID != id1 {
		t.Fatalf("expected reuse of %s, got %s", id1, again.ID)
	}
}

func TestGetOrCreateConversation_ReuseAndCreate(t *testing.T) {
	db := newConversationTestDB(t)
	store := NewConversationStore(db)
	userID := uuid.New()

	// First call creates.
	c1, err := store.GetOrCreateConversation("global", nil, userID)
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if c1.ID == uuid.Nil {
		t.Fatalf("expected a non-nil conversation ID")
	}

	// Second call with the same scope reuses.
	c2, err := store.GetOrCreateConversation("global", nil, userID)
	if err != nil {
		t.Fatalf("reuse: %v", err)
	}
	if c2.ID != c1.ID {
		t.Fatalf("expected reuse of %s, got %s", c1.ID, c2.ID)
	}

	// Different surface → new conversation.
	c3, err := store.GetOrCreateConversation("draw", nil, userID)
	if err != nil {
		t.Fatalf("new surface: %v", err)
	}
	if c3.ID == c1.ID {
		t.Fatalf("expected a distinct conversation for surface=draw")
	}

	// Same surface but with an entity → new conversation.
	entity := uuid.New()
	c4, err := store.GetOrCreateConversation("draw", &entity, userID)
	if err != nil {
		t.Fatalf("new entity: %v", err)
	}
	if c4.ID == c3.ID {
		t.Fatalf("expected a distinct conversation for surface=draw+entity")
	}
	// And it reuses on the second entity-scoped call.
	c4b, err := store.GetOrCreateConversation("draw", &entity, userID)
	if err != nil {
		t.Fatalf("reuse entity: %v", err)
	}
	if c4b.ID != c4.ID {
		t.Fatalf("expected reuse of entity-scoped conversation")
	}

	// Different user, same surface → new conversation (scope includes user).
	c5, err := store.GetOrCreateConversation("global", nil, uuid.New())
	if err != nil {
		t.Fatalf("new user: %v", err)
	}
	if c5.ID == c1.ID {
		t.Fatalf("expected a distinct conversation for a different user")
	}
}

func TestAppendMessage_UpdatesLeafAndParentChain(t *testing.T) {
	db := newConversationTestDB(t)
	store := NewConversationStore(db)
	userID := uuid.New()

	conv, err := store.GetOrCreateConversation("global", nil, userID)
	if err != nil {
		t.Fatalf("create conv: %v", err)
	}
	if conv.LeafID != nil {
		t.Fatalf("fresh conversation should have nil LeafID")
	}

	// First message: parent defaults to nil (root).
	m1, err := store.AppendMessage(conv.ID, RoleUser, []ContentBlock{{Type: "text", Text: "hi"}}, nil, false, "")
	if err != nil {
		t.Fatalf("append m1: %v", err)
	}
	if m1.ParentID != nil {
		t.Fatalf("first message ParentID should be nil (root), got %v", m1.ParentID)
	}

	// Reload conversation: LeafID advanced to m1, LastMessageAt set.
	reloaded, err := store.GetOrCreateConversation("global", nil, userID)
	if err != nil {
		t.Fatalf("reload: %v", err)
	}
	if reloaded.LeafID == nil || *reloaded.LeafID != m1.ID {
		t.Fatalf("LeafID should be m1 (%s), got %v", m1.ID, reloaded.LeafID)
	}
	if reloaded.LastMessageAt == nil {
		t.Fatalf("LastMessageAt should be set after first append")
	}
	firstActivity := *reloaded.LastMessageAt

	// Second message: parent defaults to current leaf (m1).
	m2, err := store.AppendMessage(conv.ID, RoleAssistant, []ContentBlock{{Type: "text", Text: "hello"}}, nil, false, "")
	if err != nil {
		t.Fatalf("append m2: %v", err)
	}
	if m2.ParentID == nil || *m2.ParentID != m1.ID {
		t.Fatalf("m2.ParentID should default to leaf m1 (%s), got %v", m1.ID, m2.ParentID)
	}

	reloaded2, err := store.GetOrCreateConversation("global", nil, userID)
	if err != nil {
		t.Fatalf("reload2: %v", err)
	}
	if reloaded2.LeafID == nil || *reloaded2.LeafID != m2.ID {
		t.Fatalf("LeafID should advance to m2 (%s), got %v", m2.ID, reloaded2.LeafID)
	}
	if reloaded2.LastMessageAt == nil || reloaded2.LastMessageAt.Before(firstActivity) {
		t.Fatalf("LastMessageAt should be non-decreasing across appends")
	}
}

// TestLoadHistory_FullTrajectoryChronological constructs a realistic multi-turn
// trajectory — user → assistant(with tool_use) → tool_result(user) → assistant
// — and asserts LoadHistory walks the leaf→root ParentID chain and returns it in
// chronological (oldest→newest) order, with every content block preserved.
func TestLoadHistory_FullTrajectoryChronological(t *testing.T) {
	db := newConversationTestDB(t)
	store := NewConversationStore(db)
	userID := uuid.New()

	conv, err := store.GetOrCreateConversation("global", nil, userID)
	if err != nil {
		t.Fatalf("create conv: %v", err)
	}

	// Turn 1: user asks.
	userBlocks := []ContentBlock{{Type: "text", Text: "draw a prometheus diagram"}}
	if _, err := store.AppendMessage(conv.ID, RoleUser, userBlocks, nil, false, ""); err != nil {
		t.Fatalf("append user: %v", err)
	}

	// Turn 1: assistant replies with text + a tool_use block.
	asstBlocks := []ContentBlock{
		{Type: "text", Text: "sure, generating"},
		{Type: "tool_use", ToolUseID: "tu_1", ToolName: "generate_diagram", Input: json.RawMessage(`{"kind":"prometheus"}`)},
	}
	if _, err := store.AppendMessage(conv.ID, RoleAssistant, asstBlocks, nil, false, ""); err != nil {
		t.Fatalf("append assistant: %v", err)
	}

	// Turn 1: tool_result comes back as a user-role message (Anthropic convention).
	toolResultBlocks := []ContentBlock{ToolResultBlock("tu_1", "diagram created: 3 modules", false)}
	if _, err := store.AppendMessage(conv.ID, RoleUser, toolResultBlocks, nil, false, ""); err != nil {
		t.Fatalf("append tool_result: %v", err)
	}

	// Turn 2: assistant final answer.
	finalBlocks := []ContentBlock{{Type: "text", Text: "done — prometheus has 3 modules"}}
	if _, err := store.AppendMessage(conv.ID, RoleAssistant, finalBlocks, nil, false, ""); err != nil {
		t.Fatalf("append final: %v", err)
	}

	history, err := store.LoadHistory(conv.ID)
	if err != nil {
		t.Fatalf("load history: %v", err)
	}
	if len(history) != 4 {
		t.Fatalf("expected 4 messages, got %d", len(history))
	}

	// Chronological order (oldest → newest).
	// message 2 is the tool_result carrier: persisted under role=user (Anthropic
	// shape) but MUST reload as RoleTool so the OpenAI-compatible provider emits a
	// "tool" message after the assistant's tool_calls (else DeepSeek 400 on replay).
	wantRoles := []Role{RoleUser, RoleAssistant, RoleTool, RoleAssistant}
	for i, want := range wantRoles {
		if history[i].Role != want {
			t.Fatalf("message %d: want role %q, got %q", i, want, history[i].Role)
		}
	}

	// Full trajectory preserved: assistant tool_use block survives round-trip.
	if !reflect.DeepEqual(history[1].Content, asstBlocks) {
		t.Fatalf("assistant content not preserved.\n want %+v\n got  %+v", asstBlocks, history[1].Content)
	}
	uses := ExtractToolUses(history[1].Content)
	if len(uses) != 1 || uses[0].ToolUseID != "tu_1" || uses[0].ToolName != "generate_diagram" {
		t.Fatalf("tool_use block not preserved: %+v", uses)
	}

	// tool_result block survives round-trip and references the matching tool_use.
	if len(history[2].Content) != 1 ||
		history[2].Content[0].Type != "tool_result" ||
		history[2].Content[0].ToolUseIDRef != "tu_1" ||
		history[2].Content[0].Content != "diagram created: 3 modules" {
		t.Fatalf("tool_result block not preserved: %+v", history[2].Content)
	}

	// First and last text blocks intact.
	if ExtractText(history[0].Content) != "draw a prometheus diagram" {
		t.Fatalf("first user text not preserved: %q", ExtractText(history[0].Content))
	}
	if ExtractText(history[3].Content) != "done — prometheus has 3 modules" {
		t.Fatalf("final assistant text not preserved: %q", ExtractText(history[3].Content))
	}
}

func TestLoadHistory_EmptyConversation(t *testing.T) {
	db := newConversationTestDB(t)
	store := NewConversationStore(db)

	conv, err := store.GetOrCreateConversation("global", nil, uuid.New())
	if err != nil {
		t.Fatalf("create conv: %v", err)
	}
	history, err := store.LoadHistory(conv.ID)
	if err != nil {
		t.Fatalf("load empty history: %v", err)
	}
	if len(history) != 0 {
		t.Fatalf("expected empty history, got %d", len(history))
	}
}

func TestLoadDisplayMessages_FlattensWithParity(t *testing.T) {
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

	msgs, err := store.LoadDisplayMessages(conv.ID)
	if err != nil {
		t.Fatalf("LoadDisplayMessages: %v", err)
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

func TestLoadDisplayMessages_StripsComposerReferenceContext(t *testing.T) {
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

	msgs, err := store.LoadDisplayMessages(conv.ID)
	if err != nil {
		t.Fatalf("LoadDisplayMessages: %v", err)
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

func TestLoadDisplayMessages_EmptyForNoMessages(t *testing.T) {
	db := newConversationTestDB(t)
	store := NewConversationStore(db)
	userID := uuid.New()

	conv, err := store.GetOrCreateConversation("cody", nil, userID)
	if err != nil {
		t.Fatalf("create conv: %v", err)
	}
	// No messages → empty slice (not error), so the caller can fall back to legacy.
	msgs, err := store.LoadDisplayMessages(conv.ID)
	if err != nil {
		t.Fatalf("LoadDisplayMessages: %v", err)
	}
	if len(msgs) != 0 {
		t.Fatalf("expected 0 display bubbles for empty conversation, got %d", len(msgs))
	}

	// Unknown conversation id → empty slice, not error.
	if msgs, err := store.LoadDisplayMessages(uuid.New()); err != nil || len(msgs) != 0 {
		t.Fatalf("unknown conversation should yield empty, no error: msgs=%d err=%v", len(msgs), err)
	}
}
