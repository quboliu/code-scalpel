package agent

import (
	"context"
	"errors"
	"strings"
	"sync"
	"testing"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

func TestLoadTrajectoryPreservesIdentityAndRawMessage(t *testing.T) {
	db := newConversationTestDB(t)
	store := NewConversationStore(db)
	conv, err := store.GetOrCreateConversation("cody", nil, uuid.New())
	if err != nil {
		t.Fatalf("create conversation: %v", err)
	}

	ctx := context.Background()
	user, err := store.CompareAndAppendMessage(ctx, conv.ID, nil, nil, TrajectoryWrite{
		Message: TextMessage(RoleUser, "inspect the repository"),
	})
	if err != nil {
		t.Fatalf("append user: %v", err)
	}
	assistant, err := store.CompareAndAppendMessage(ctx, conv.ID, testUUIDPtr(user.ID), testUUIDPtr(user.ID), TrajectoryWrite{
		Message: Message{Role: RoleAssistant, Content: []ContentBlock{{
			Type: "tool_use", ToolUseID: "tu_raw", ToolName: "read_file",
		}}},
	})
	if err != nil {
		t.Fatalf("append assistant: %v", err)
	}
	rawOutput := strings.Repeat("raw-result-", 6_000)
	toolResult, err := store.CompareAndAppendMessage(ctx, conv.ID, testUUIDPtr(assistant.ID), testUUIDPtr(assistant.ID), TrajectoryWrite{
		Message: Message{Role: RoleTool, Content: []ContentBlock{
			ToolResultBlock("tu_raw", rawOutput, false),
		}},
		IsSidechain: true,
		AgentID:     "agent-1",
	})
	if err != nil {
		t.Fatalf("append tool result: %v", err)
	}

	trajectory, err := store.LoadTrajectory(ctx, conv.ID)
	if err != nil {
		t.Fatalf("load trajectory: %v", err)
	}
	if trajectory.LeafID == nil || *trajectory.LeafID != toolResult.ID {
		t.Fatalf("leaf = %v, want %s", trajectory.LeafID, toolResult.ID)
	}
	if len(trajectory.Messages) != 3 {
		t.Fatalf("messages = %d, want 3", len(trajectory.Messages))
	}
	if trajectory.Messages[1].ParentID == nil || *trajectory.Messages[1].ParentID != user.ID {
		t.Fatalf("assistant parent = %v, want %s", trajectory.Messages[1].ParentID, user.ID)
	}
	gotResult := trajectory.Messages[2]
	if gotResult.ParentID == nil || *gotResult.ParentID != assistant.ID {
		t.Fatalf("tool result parent = %v, want %s", gotResult.ParentID, assistant.ID)
	}
	if gotResult.Message.Role != RoleTool {
		t.Fatalf("tool result role = %q, want %q", gotResult.Message.Role, RoleTool)
	}
	if len(gotResult.Message.Content) != 1 || gotResult.Message.Content[0].Content != rawOutput {
		t.Fatal("raw tool result did not survive the store round trip")
	}
	if !gotResult.IsSidechain || gotResult.AgentID != "agent-1" {
		t.Fatalf("sidechain metadata = (%t, %q)", gotResult.IsSidechain, gotResult.AgentID)
	}
}

func TestCompareAndAppendMessageConcurrentSameLeafOnlyOneCommits(t *testing.T) {
	db := newConversationTestDB(t)
	store := NewConversationStore(db)
	conv, err := store.GetOrCreateConversation("cody", nil, uuid.New())
	if err != nil {
		t.Fatalf("create conversation: %v", err)
	}

	type outcome struct {
		stored StoredTrajectoryMessage
		err    error
	}
	start := make(chan struct{})
	outcomes := make(chan outcome, 2)
	var wg sync.WaitGroup
	for _, text := range []string{"writer-a", "writer-b"} {
		text := text
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			stored, err := store.CompareAndAppendMessage(
				context.Background(), conv.ID, nil, nil,
				TrajectoryWrite{Message: TextMessage(RoleUser, text)},
			)
			outcomes <- outcome{stored: stored, err: err}
		}()
	}
	close(start)
	wg.Wait()
	close(outcomes)

	var winner StoredTrajectoryMessage
	successes, conflicts := 0, 0
	for result := range outcomes {
		switch {
		case result.err == nil:
			successes++
			winner = result.stored
		case errors.Is(result.err, ErrHistoryConflict):
			conflicts++
		default:
			t.Fatalf("unexpected append error: %v", result.err)
		}
	}
	if successes != 1 || conflicts != 1 {
		t.Fatalf("successes=%d conflicts=%d, want 1/1", successes, conflicts)
	}

	trajectory, err := store.LoadTrajectory(context.Background(), conv.ID)
	if err != nil {
		t.Fatalf("load trajectory: %v", err)
	}
	if len(trajectory.Messages) != 1 || trajectory.Messages[0].ID != winner.ID {
		t.Fatalf("active trajectory = %+v, want only winner %s", trajectory.Messages, winner.ID)
	}
	if got := countConversationMessages(t, db, conv.ID); got != 1 {
		t.Fatalf("persisted rows = %d, want 1; losing transaction left rows", got)
	}
}

func TestCompareAndReplaceTailInstallsBoundaryBeforeRecent(t *testing.T) {
	db := newConversationTestDB(t)
	store := NewConversationStore(db)
	conv, err := store.GetOrCreateConversation("cody", nil, uuid.New())
	if err != nil {
		t.Fatalf("create conversation: %v", err)
	}
	ctx := context.Background()

	older := mustCASAppend(t, store, conv.ID, nil, nil, TextMessage(RoleUser, "older"))
	recentUser := mustCASAppend(t, store, conv.ID, testUUIDPtr(older.ID), testUUIDPtr(older.ID), TextMessage(RoleUser, "recent-user"))
	recentAssistant := mustCASAppend(t, store, conv.ID, testUUIDPtr(recentUser.ID), testUUIDPtr(recentUser.ID), TextMessage(RoleAssistant, "recent-assistant"))

	replacement, err := store.CompareAndReplaceTail(
		ctx,
		conv.ID,
		testUUIDPtr(recentAssistant.ID),
		testUUIDPtr(older.ID),
		[]TrajectoryWrite{
			{Message: Message{Role: RoleSystem, Content: []ContentBlock{{Type: "compact_boundary", Text: "summary"}}}},
			{Message: TextMessage(RoleUser, "recent-user")},
			{Message: TextMessage(RoleAssistant, "recent-assistant")},
		},
	)
	if err != nil {
		t.Fatalf("replace tail: %v", err)
	}
	if len(replacement) != 3 {
		t.Fatalf("replacement rows = %d, want 3", len(replacement))
	}
	assertParent(t, replacement[0].ParentID, older.ID)
	assertParent(t, replacement[1].ParentID, replacement[0].ID)
	assertParent(t, replacement[2].ParentID, replacement[1].ID)

	trajectory, err := store.LoadTrajectory(ctx, conv.ID)
	if err != nil {
		t.Fatalf("load trajectory: %v", err)
	}
	if len(trajectory.Messages) != 4 {
		t.Fatalf("active messages = %d, want older + boundary + two recent", len(trajectory.Messages))
	}
	if trajectory.Messages[1].Message.Content[0].Type != "compact_boundary" {
		t.Fatalf("message after anchor is not boundary: %+v", trajectory.Messages[1])
	}
	if ExtractText(trajectory.Messages[2].Message.Content) != "recent-user" ||
		ExtractText(trajectory.Messages[3].Message.Content) != "recent-assistant" {
		t.Fatalf("recent replacement order lost: %+v", trajectory.Messages)
	}
	if trajectory.LeafID == nil || *trajectory.LeafID != replacement[2].ID {
		t.Fatalf("leaf = %v, want replacement tail %s", trajectory.LeafID, replacement[2].ID)
	}
	if got := countConversationMessages(t, db, conv.ID); got != 6 {
		t.Fatalf("all rows = %d, want original 3 + replacement 3", got)
	}
}

func TestCompareAndAppendVersusReplaceOnlyOneCommits(t *testing.T) {
	db := newConversationTestDB(t)
	store := NewConversationStore(db)
	conv, err := store.GetOrCreateConversation("cody", nil, uuid.New())
	if err != nil {
		t.Fatalf("create conversation: %v", err)
	}
	ctx := context.Background()

	anchor := mustCASAppend(t, store, conv.ID, nil, nil, TextMessage(RoleUser, "anchor"))
	middle := mustCASAppend(t, store, conv.ID, testUUIDPtr(anchor.ID), testUUIDPtr(anchor.ID), TextMessage(RoleAssistant, "middle"))
	leaf := mustCASAppend(t, store, conv.ID, testUUIDPtr(middle.ID), testUUIDPtr(middle.ID), TextMessage(RoleUser, "leaf"))
	expected := testUUIDPtr(leaf.ID)

	type outcome struct {
		kind string
		err  error
	}
	start := make(chan struct{})
	outcomes := make(chan outcome, 2)
	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		<-start
		_, err := store.CompareAndAppendMessage(ctx, conv.ID, expected, expected, TrajectoryWrite{
			Message: TextMessage(RoleAssistant, "append-winner"),
		})
		outcomes <- outcome{kind: "append", err: err}
	}()
	go func() {
		defer wg.Done()
		<-start
		_, err := store.CompareAndReplaceTail(ctx, conv.ID, expected, testUUIDPtr(anchor.ID), []TrajectoryWrite{
			{Message: Message{Role: RoleSystem, Content: []ContentBlock{{Type: "compact_boundary", Text: "summary"}}}},
			{Message: TextMessage(RoleUser, "replacement-recent")},
		})
		outcomes <- outcome{kind: "replace", err: err}
	}()
	close(start)
	wg.Wait()
	close(outcomes)

	winner := ""
	conflicts := 0
	for result := range outcomes {
		switch {
		case result.err == nil:
			if winner != "" {
				t.Fatalf("both operations committed: %s and %s", winner, result.kind)
			}
			winner = result.kind
		case errors.Is(result.err, ErrHistoryConflict):
			conflicts++
		default:
			t.Fatalf("%s failed unexpectedly: %v", result.kind, result.err)
		}
	}
	if winner == "" || conflicts != 1 {
		t.Fatalf("winner=%q conflicts=%d, want one winner and one conflict", winner, conflicts)
	}

	trajectory, err := store.LoadTrajectory(ctx, conv.ID)
	if err != nil {
		t.Fatalf("load trajectory: %v", err)
	}
	switch winner {
	case "append":
		if len(trajectory.Messages) != 4 || ExtractText(trajectory.Messages[3].Message.Content) != "append-winner" {
			t.Fatalf("append winner active trajectory = %+v", trajectory.Messages)
		}
		if got := countConversationMessages(t, db, conv.ID); got != 4 {
			t.Fatalf("rows after append win = %d, replacement loser was not rolled back", got)
		}
	case "replace":
		if len(trajectory.Messages) != 3 || trajectory.Messages[1].Message.Content[0].Type != "compact_boundary" ||
			ExtractText(trajectory.Messages[2].Message.Content) != "replacement-recent" {
			t.Fatalf("replace winner active trajectory = %+v", trajectory.Messages)
		}
		if got := countConversationMessages(t, db, conv.ID); got != 5 {
			t.Fatalf("rows after replace win = %d, append loser was not rolled back", got)
		}
	}
}

func mustCASAppend(
	t *testing.T,
	store *ConversationStore,
	conversationID uuid.UUID,
	expectedLeaf *uuid.UUID,
	parentID *uuid.UUID,
	message Message,
) StoredTrajectoryMessage {
	t.Helper()
	stored, err := store.CompareAndAppendMessage(
		context.Background(), conversationID, expectedLeaf, parentID, TrajectoryWrite{Message: message},
	)
	if err != nil {
		t.Fatalf("CAS append: %v", err)
	}
	return stored
}

func countConversationMessages(t *testing.T, db *gorm.DB, conversationID uuid.UUID) int64 {
	t.Helper()
	var count int64
	if err := db.Table("conversation_messages").Where("conversation_id = ?", conversationID).Count(&count).Error; err != nil {
		t.Fatalf("count conversation messages: %v", err)
	}
	return count
}

func assertParent(t *testing.T, got *uuid.UUID, want uuid.UUID) {
	t.Helper()
	if got == nil || *got != want {
		t.Fatalf("parent = %v, want %s", got, want)
	}
}

func testUUIDPtr(id uuid.UUID) *uuid.UUID {
	copy := id
	return &copy
}
