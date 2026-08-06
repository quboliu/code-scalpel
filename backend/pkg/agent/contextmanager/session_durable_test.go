package contextmanager

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

func TestDurableContextSession_RecordPersistsFullRawToolResult(t *testing.T) {
	store, ref, _ := newDurableContextFixture(t)
	manager := NewManager(Options{
		Store:         store,
		ContextLimit:  180,
		OutputReserve: 20,
		CountPrompt:   durablePromptTokens,
	})
	session := durableOpen(t, manager, ref)

	rawResult := strings.Repeat("raw-result-", 2_000)
	durableRecord(t, session, agent.TextMessage(agent.RoleUser, "inspect packages"))
	durableRecord(t, session, agent.Message{Role: agent.RoleAssistant, Content: []agent.ContentBlock{{
		Type: "tool_use", ToolUseID: "tu-raw", ToolName: "refetchable_read",
	}}})
	durableRecord(t, session, agent.Message{Role: agent.RoleTool, Content: []agent.ContentBlock{
		agent.ToolResultBlock("tu-raw", rawResult, false),
	}})
	durableRecord(t, session, agent.TextMessage(agent.RoleAssistant, "inspection complete"))
	durableRecord(t, session, agent.TextMessage(agent.RoleUser, "later question"))
	durableRecord(t, session, agent.TextMessage(agent.RoleAssistant, "later answer"))
	durableRecord(t, session, agent.TextMessage(agent.RoleUser, "current query"))

	prepared, err := session.Prepare(context.Background(), agent.PromptEnvelope{
		Request:          agent.ChatCompletionRequest{Model: "contract-model"},
		ContextLimit:     180,
		OutputReserve:    20,
		RefetchableTools: map[string]bool{"refetchable_read": true},
	})
	if err != nil {
		t.Fatalf("prepare projected prompt: %v", err)
	}
	if prepared.Report.Action != agent.ContextPrepareReduced {
		t.Fatalf("prepare action = %q, want %q", prepared.Report.Action, agent.ContextPrepareReduced)
	}
	if durableResultContent(prepared.Request.Messages, "tu-raw") == rawResult {
		t.Fatal("fixture invalid: provider projection retained the full refetchable result")
	}

	trajectory, err := store.LoadTrajectory(context.Background(), *ref.ConversationID)
	if err != nil {
		t.Fatalf("load durable trajectory: %v", err)
	}
	if got := durableResultContent(durableMessages(trajectory), "tu-raw"); got != rawResult {
		t.Fatalf("persisted raw result changed: got %d bytes, want %d", len(got), len(rawResult))
	}
}

func TestDurableContextSession_OpenIsolatesIncompleteTailAndBranchesFromSafeLeaf(t *testing.T) {
	store, ref, db := newDurableContextFixture(t)
	ctx := context.Background()

	root := durableAppend(t, store, *ref.ConversationID, nil, nil, agent.TextMessage(agent.RoleUser, "complete question"))
	safeLeaf := durableAppend(t, store, *ref.ConversationID, durableUUID(root.ID), durableUUID(root.ID), agent.TextMessage(agent.RoleAssistant, "complete answer"))
	tailUser := durableAppend(t, store, *ref.ConversationID, durableUUID(safeLeaf.ID), durableUUID(safeLeaf.ID), agent.TextMessage(agent.RoleUser, "interrupted question"))
	rawLeaf := durableAppend(t, store, *ref.ConversationID, durableUUID(tailUser.ID), durableUUID(tailUser.ID), agent.Message{
		Role: agent.RoleAssistant,
		Content: []agent.ContentBlock{{
			Type: "tool_use", ToolUseID: "tu-incomplete", ToolName: "read_file",
		}},
	})

	session := durableOpen(t, NewManager(Options{Store: store}), ref)
	durableRecord(t, session, agent.TextMessage(agent.RoleUser, "resumed question"))

	trajectory, err := store.LoadTrajectory(ctx, *ref.ConversationID)
	if err != nil {
		t.Fatalf("load resumed trajectory: %v", err)
	}
	if len(trajectory.Messages) != 3 {
		t.Fatalf("active trajectory messages = %d, want complete turn + resumed user", len(trajectory.Messages))
	}
	newLeaf := trajectory.Messages[2]
	if trajectory.LeafID == nil || *trajectory.LeafID != newLeaf.ID {
		t.Fatalf("active leaf = %v, want resumed message %s", trajectory.LeafID, newLeaf.ID)
	}
	if newLeaf.ParentID == nil || *newLeaf.ParentID != safeLeaf.ID {
		t.Fatalf("resumed parent = %v, want last safe leaf %s", newLeaf.ParentID, safeLeaf.ID)
	}
	if got := agent.ExtractText(newLeaf.Message.Content); got != "resumed question" {
		t.Fatalf("resumed leaf text = %q", got)
	}
	if got := durableConversationMessageCount(t, db, *ref.ConversationID); got != 5 {
		t.Fatalf("raw rows = %d, want original 4 plus resumed branch", got)
	}
	if rawLeaf.ID == safeLeaf.ID {
		t.Fatal("fixture invalid: raw leaf and safe leaf are equal")
	}
}

func TestDurableContextSession_OpenRejectsMiddleCorruption(t *testing.T) {
	store, ref, _ := newDurableContextFixture(t)
	conversationID := *ref.ConversationID

	root := durableAppend(t, store, conversationID, nil, nil, agent.TextMessage(agent.RoleUser, "question"))
	use := durableAppend(t, store, conversationID, durableUUID(root.ID), durableUUID(root.ID), agent.Message{
		Role: agent.RoleAssistant,
		Content: []agent.ContentBlock{{
			Type: "tool_use", ToolUseID: "tu-good", ToolName: "read_file",
		}},
	})
	corrupt := durableAppend(t, store, conversationID, durableUUID(use.ID), durableUUID(use.ID), agent.Message{
		Role: agent.RoleTool,
		Content: []agent.ContentBlock{
			agent.ToolResultBlock("tu-wrong", "orphan result", false),
		},
	})
	laterUser := durableAppend(t, store, conversationID, durableUUID(corrupt.ID), durableUUID(corrupt.ID), agent.TextMessage(agent.RoleUser, "later question"))
	_ = durableAppend(t, store, conversationID, durableUUID(laterUser.ID), durableUUID(laterUser.ID), agent.TextMessage(agent.RoleAssistant, "later answer"))

	_, err := NewManager(Options{Store: store}).Open(context.Background(), ref)
	if !errors.Is(err, agent.ErrTrajectoryCorrupt) {
		t.Fatalf("Open error = %v, want ErrTrajectoryCorrupt", err)
	}
}

func TestDurableContextSession_CompactionReplaysBoundaryAndPairedRecentTurnsAfterRestart(t *testing.T) {
	store, ref, _ := newDurableContextFixture(t)
	summary := "durable compact summary"
	manager := NewManager(Options{
		Store:         store,
		ContextLimit:  240,
		OutputReserve: 20,
		CountPrompt:   durablePromptTokens,
		Summarize: func(context.Context, []agent.Message) (string, error) {
			return summary, nil
		},
	})
	session := durableOpen(t, manager, ref)
	recordDurableCompactionFixture(t, session)

	prepared, err := session.Prepare(context.Background(), agent.PromptEnvelope{
		Request:       agent.ChatCompletionRequest{Model: "contract-model"},
		ContextLimit:  240,
		OutputReserve: 20,
	})
	if err != nil {
		t.Fatalf("compact: %v", err)
	}
	if prepared.Report.Action != agent.ContextPrepareCompacted {
		t.Fatalf("prepare action = %q, want %q", prepared.Report.Action, agent.ContextPrepareCompacted)
	}

	stored, err := store.LoadTrajectory(context.Background(), *ref.ConversationID)
	if err != nil {
		t.Fatalf("load compacted trajectory: %v", err)
	}
	if len(stored.Messages) == 0 || !IsBoundaryMessage(stored.Messages[0].Message) {
		t.Fatal("durable compacted trajectory does not start with a boundary")
	}
	assertDurablePairing(t, durableMessages(stored), "tu-recent")

	restarted := durableOpen(t, NewManager(Options{
		Store:         store,
		ContextLimit:  10_000,
		OutputReserve: 20,
		CountPrompt:   durablePromptTokens,
	}), ref)
	replayed, err := restarted.Prepare(context.Background(), agent.PromptEnvelope{
		Request:       agent.ChatCompletionRequest{Model: "contract-model"},
		ContextLimit:  10_000,
		OutputReserve: 20,
	})
	if err != nil {
		t.Fatalf("prepare after restart: %v", err)
	}
	if len(replayed.Request.Messages) == 0 || replayed.Request.Messages[0].Role != agent.RoleUser {
		t.Fatalf("replay head = %+v, want user-readable boundary summary", replayed.Request.Messages)
	}
	if head := agent.ExtractText(replayed.Request.Messages[0].Content); !strings.Contains(head, BoundarySummaryPrefix) || !strings.Contains(head, summary) {
		t.Fatalf("replay boundary text = %q", head)
	}
	assertDurablePairing(t, replayed.Request.Messages, "tu-recent")
}

func TestDurableContextSession_CancelledSummarizerDoesNotPersistBoundary(t *testing.T) {
	store, ref, db := newDurableContextFixture(t)
	var cancel context.CancelFunc
	manager := NewManager(Options{
		Store:         store,
		ContextLimit:  160,
		OutputReserve: 20,
		CountPrompt:   durablePromptTokens,
		Summarize: func(ctx context.Context, _ []agent.Message) (string, error) {
			cancel()
			<-ctx.Done()
			return "", ctx.Err()
		},
	})
	session := durableOpen(t, manager, ref)
	for turn := 0; turn < 6; turn++ {
		durableRecord(t, session, agent.TextMessage(agent.RoleUser, fmt.Sprintf("question-%d %s", turn, strings.Repeat("q", 900))))
		durableRecord(t, session, agent.TextMessage(agent.RoleAssistant, fmt.Sprintf("answer-%d %s", turn, strings.Repeat("a", 900))))
	}
	durableRecord(t, session, agent.TextMessage(agent.RoleUser, "current query"))

	before, err := store.LoadTrajectory(context.Background(), *ref.ConversationID)
	if err != nil {
		t.Fatalf("load before cancellation: %v", err)
	}
	rowsBefore := durableConversationMessageCount(t, db, *ref.ConversationID)
	prepareCtx, cancelFn := context.WithCancel(context.Background())
	cancel = cancelFn
	_, err = session.Prepare(prepareCtx, agent.PromptEnvelope{
		Request:       agent.ChatCompletionRequest{Model: "contract-model"},
		ContextLimit:  160,
		OutputReserve: 20,
	})
	cancelFn()
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("Prepare error = %v, want context.Canceled", err)
	}

	after, err := store.LoadTrajectory(context.Background(), *ref.ConversationID)
	if err != nil {
		t.Fatalf("load after cancellation: %v", err)
	}
	if !reflect.DeepEqual(after.LeafID, before.LeafID) {
		t.Fatalf("leaf changed after canceled summary: before=%v after=%v", before.LeafID, after.LeafID)
	}
	if got := durableConversationMessageCount(t, db, *ref.ConversationID); got != rowsBefore {
		t.Fatalf("rows after canceled summary = %d, want unchanged %d", got, rowsBefore)
	}
	for _, stored := range after.Messages {
		if IsBoundaryMessage(stored.Message) {
			t.Fatal("canceled summarizer persisted a compact boundary")
		}
	}
}

func newDurableContextFixture(t *testing.T) (*agent.ConversationStore, agent.ConversationRef, *gorm.DB) {
	t.Helper()
	dsn := fmt.Sprintf("file:context-session-%s?mode=memory&cache=shared", uuid.NewString())
	db, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{DisableForeignKeyConstraintWhenMigrating: true})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("sqlite db: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)
	db.Callback().Create().Before("gorm:create").Register("durable_generate_uuid", func(tx *gorm.DB) {
		value := tx.Statement.ReflectValue
		if !value.IsValid() || value.Kind() != reflect.Struct {
			return
		}
		id := value.FieldByName("ID")
		if id.IsValid() && id.CanSet() && id.Type() == reflect.TypeOf(uuid.UUID{}) && id.Interface().(uuid.UUID) == uuid.Nil {
			id.Set(reflect.ValueOf(uuid.New()))
		}
	})
	for _, ddl := range []string{
		`CREATE TABLE conversations (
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
		`CREATE TABLE conversation_messages (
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
			t.Fatalf("create durable schema: %v", err)
		}
	}
	store := agent.NewConversationStore(db)
	conversationID := uuid.New()
	userID := uuid.New()
	if _, err := store.GetOrCreateConversationByID(conversationID, "cody", nil, userID); err != nil {
		t.Fatalf("create durable conversation: %v", err)
	}
	ref := agent.ConversationRef{
		RunID:          uuid.New(),
		ConversationID: durableUUID(conversationID),
		UserID:         durableUUID(userID),
		Surface:        "cody",
	}
	return store, ref, db
}

func durableOpen(t *testing.T, manager agent.ContextManager, ref agent.ConversationRef) agent.ContextSession {
	t.Helper()
	session, err := manager.Open(context.Background(), ref)
	if err != nil {
		t.Fatalf("open durable context session: %v", err)
	}
	return session
}

func durableRecord(t *testing.T, session agent.ContextSession, message agent.Message) {
	t.Helper()
	if err := session.Record(context.Background(), agent.TrajectoryEntry{Message: &message}); err != nil {
		t.Fatalf("record %s: %v", message.Role, err)
	}
}

func durableAppend(
	t *testing.T,
	store *agent.ConversationStore,
	conversationID uuid.UUID,
	expectedLeaf *uuid.UUID,
	parentID *uuid.UUID,
	message agent.Message,
) agent.StoredTrajectoryMessage {
	t.Helper()
	stored, err := store.CompareAndAppendMessage(context.Background(), conversationID, expectedLeaf, parentID, agent.TrajectoryWrite{Message: message})
	if err != nil {
		t.Fatalf("append raw %s message: %v", message.Role, err)
	}
	return stored
}

func recordDurableCompactionFixture(t *testing.T, session agent.ContextSession) {
	t.Helper()
	for turn := 0; turn < 6; turn++ {
		durableRecord(t, session, agent.TextMessage(agent.RoleUser, fmt.Sprintf("old-question-%d %s", turn, strings.Repeat("q", 1_000))))
		durableRecord(t, session, agent.TextMessage(agent.RoleAssistant, fmt.Sprintf("old-answer-%d %s", turn, strings.Repeat("a", 1_000))))
	}
	durableRecord(t, session, agent.TextMessage(agent.RoleUser, "recent tool question"))
	durableRecord(t, session, agent.Message{Role: agent.RoleAssistant, Content: []agent.ContentBlock{{
		Type: "tool_use", ToolUseID: "tu-recent", ToolName: "read_file",
	}}})
	durableRecord(t, session, agent.Message{Role: agent.RoleTool, Content: []agent.ContentBlock{
		agent.ToolResultBlock("tu-recent", "recent tool result", false),
	}})
	durableRecord(t, session, agent.TextMessage(agent.RoleAssistant, "recent tool answer"))
	durableRecord(t, session, agent.TextMessage(agent.RoleUser, "current query"))
}

func durablePromptTokens(req agent.ChatCompletionRequest) int {
	chars := 500
	for _, message := range req.Messages {
		chars += 1_000
		for _, block := range message.Content {
			chars += len(block.Text) + len(block.Content) + len(block.ToolName) + len(block.Input)
		}
	}
	return (chars + 99) / 100
}

func durableMessages(trajectory agent.ConversationTrajectory) []agent.Message {
	messages := make([]agent.Message, len(trajectory.Messages))
	for i := range trajectory.Messages {
		messages[i] = trajectory.Messages[i].Message
	}
	return messages
}

func durableResultContent(messages []agent.Message, toolUseID string) string {
	for _, message := range messages {
		for _, block := range message.Content {
			if block.Type == "tool_result" && block.ToolUseIDRef == toolUseID {
				return block.Content
			}
		}
	}
	return ""
}

func assertDurablePairing(t *testing.T, messages []agent.Message, wantID string) {
	t.Helper()
	uses := 0
	results := 0
	for _, message := range messages {
		for _, block := range message.Content {
			if block.Type == "tool_use" && block.ToolUseID == wantID {
				uses++
			}
			if block.Type == "tool_result" && block.ToolUseIDRef == wantID {
				results++
			}
		}
	}
	if uses != 1 || results != 1 {
		t.Fatalf("pair %q: tool_use=%d tool_result=%d, want 1/1", wantID, uses, results)
	}
}

func durableConversationMessageCount(t *testing.T, db *gorm.DB, conversationID uuid.UUID) int64 {
	t.Helper()
	var count int64
	if err := db.Table("conversation_messages").Where("conversation_id = ?", conversationID).Count(&count).Error; err != nil {
		t.Fatalf("count durable rows: %v", err)
	}
	return count
}

func durableUUID(id uuid.UUID) *uuid.UUID {
	copy := id
	return &copy
}
