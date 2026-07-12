package contextmanager

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

func TestContextSessionRecovery_UserOnlyCrashTailIsQuarantined(t *testing.T) {
	store, ref, db := newDurableContextFixture(t)
	conversationID := *ref.ConversationID
	root := durableAppend(t, store, conversationID, nil, nil, agent.TextMessage(agent.RoleUser, "complete question"))
	safeLeaf := durableAppend(t, store, conversationID, durableUUID(root.ID), durableUUID(root.ID), agent.TextMessage(agent.RoleAssistant, "complete answer"))
	danglingUser := durableAppend(t, store, conversationID, durableUUID(safeLeaf.ID), durableUUID(safeLeaf.ID), agent.TextMessage(agent.RoleUser, "crashed request"))

	session := durableOpen(t, NewManager(Options{Store: store}), ref)
	resumed := agent.TextMessage(agent.RoleUser, "resumed request")
	if err := session.Record(context.Background(), agent.TrajectoryEntry{Message: &resumed}); err != nil {
		t.Fatalf("record after user-only crash tail: %v", err)
	}

	trajectory, err := store.LoadTrajectory(context.Background(), conversationID)
	if err != nil {
		t.Fatalf("load resumed trajectory: %v", err)
	}
	if len(trajectory.Messages) != 3 {
		t.Fatalf("active messages = %d, want complete turn plus resumed user", len(trajectory.Messages))
	}
	leaf := trajectory.Messages[len(trajectory.Messages)-1]
	if leaf.ParentID == nil || *leaf.ParentID != safeLeaf.ID {
		t.Fatalf("resumed parent = %v, want safe leaf %s", leaf.ParentID, safeLeaf.ID)
	}
	if trajectory.LeafID == nil || *trajectory.LeafID != leaf.ID || leaf.ID == danglingUser.ID {
		t.Fatalf("active leaf = %v, want resumed branch leaf %s", trajectory.LeafID, leaf.ID)
	}
	if got := durableConversationMessageCount(t, db, conversationID); got != 4 {
		t.Fatalf("raw rows = %d, want dangling audit row retained plus resumed branch", got)
	}
}

func TestContextSessionRecovery_ToolResultLastCrashTailIsQuarantined(t *testing.T) {
	store, ref, db := newDurableContextFixture(t)
	conversationID := *ref.ConversationID
	root := durableAppend(t, store, conversationID, nil, nil, agent.TextMessage(agent.RoleUser, "complete question"))
	safeLeaf := durableAppend(t, store, conversationID, durableUUID(root.ID), durableUUID(root.ID), agent.TextMessage(agent.RoleAssistant, "complete answer"))
	tailUser := durableAppend(t, store, conversationID, durableUUID(safeLeaf.ID), durableUUID(safeLeaf.ID), agent.TextMessage(agent.RoleUser, "tool question"))
	toolUse := durableAppend(t, store, conversationID, durableUUID(tailUser.ID), durableUUID(tailUser.ID), agent.Message{
		Role: agent.RoleAssistant,
		Content: []agent.ContentBlock{{
			Type: "tool_use", ToolUseID: "crash-tool", ToolName: "write_once",
		}},
	})
	toolResult := durableAppend(t, store, conversationID, durableUUID(toolUse.ID), durableUUID(toolUse.ID), agent.Message{
		Role: agent.RoleTool,
		Content: []agent.ContentBlock{
			agent.ToolResultBlock("crash-tool", "side effect committed", false),
		},
	})

	session := durableOpen(t, NewManager(Options{Store: store}), ref)
	resumed := agent.TextMessage(agent.RoleUser, "resumed request")
	if err := session.Record(context.Background(), agent.TrajectoryEntry{Message: &resumed}); err != nil {
		t.Fatalf("record after tool-result crash tail: %v", err)
	}

	trajectory, err := store.LoadTrajectory(context.Background(), conversationID)
	if err != nil {
		t.Fatalf("load resumed trajectory: %v", err)
	}
	if len(trajectory.Messages) != 3 {
		t.Fatalf("active messages = %d, want complete turn plus resumed user", len(trajectory.Messages))
	}
	leaf := trajectory.Messages[len(trajectory.Messages)-1]
	if leaf.ParentID == nil || *leaf.ParentID != safeLeaf.ID {
		t.Fatalf("resumed parent = %v, want pre-tool safe leaf %s", leaf.ParentID, safeLeaf.ID)
	}
	if trajectory.LeafID == nil || *trajectory.LeafID != leaf.ID || leaf.ID == toolResult.ID {
		t.Fatalf("active leaf = %v, want resumed branch leaf %s", trajectory.LeafID, leaf.ID)
	}
	if got := durableConversationMessageCount(t, db, conversationID); got != 6 {
		t.Fatalf("raw rows = %d, want interrupted tool rows retained without replay", got)
	}
}

func TestContextSessionRecovery_DurableToolTopologyMismatchIsRejectedWithoutWrite(t *testing.T) {
	store, ref, db := newDurableContextFixture(t)
	session := durableOpen(t, NewManager(Options{Store: store}), ref)
	durableRecord(t, session, agent.TextMessage(agent.RoleUser, "question"))
	before, err := store.LoadTrajectory(context.Background(), *ref.ConversationID)
	if err != nil {
		t.Fatalf("load before mismatch: %v", err)
	}
	rowsBefore := durableConversationMessageCount(t, db, *ref.ConversationID)

	canonical := agent.Message{Role: agent.RoleAssistant, Content: []agent.ContentBlock{{
		Type: "tool_use", ToolUseID: "canonical-id", ToolName: "read_file",
	}}}
	durable := agent.Message{Role: agent.RoleAssistant, Content: []agent.ContentBlock{{
		Type: "tool_use", ToolUseID: "durable-id", ToolName: "read_file",
	}}}
	err = session.Record(context.Background(), agent.TrajectoryEntry{
		Message:        &canonical,
		DurableMessage: &durable,
	})
	if !errors.Is(err, agent.ErrTrajectoryCorrupt) {
		t.Fatalf("mismatched durable topology error = %v, want ErrTrajectoryCorrupt", err)
	}

	after, err := store.LoadTrajectory(context.Background(), *ref.ConversationID)
	if err != nil {
		t.Fatalf("load after mismatch: %v", err)
	}
	if before.LeafID == nil || after.LeafID == nil || *after.LeafID != *before.LeafID {
		t.Fatalf("leaf changed after rejected durable write: before=%v after=%v", before.LeafID, after.LeafID)
	}
	if got := durableConversationMessageCount(t, db, *ref.ConversationID); got != rowsBefore {
		t.Fatalf("rows after rejected durable write = %d, want unchanged %d", got, rowsBefore)
	}
}

func TestContextSessionRecovery_CancellationsDoNotOpenCompactionBreaker(t *testing.T) {
	var cancel context.CancelFunc
	allowSuccess := false
	summarizeCalls := 0
	manager := NewManager(Options{
		ContextLimit:  100,
		OutputReserve: 10,
		CountPrompt: func(request agent.ChatCompletionRequest) int {
			return len(request.Messages)*10 + 10
		},
		Summarize: func(ctx context.Context, _ []agent.Message) (string, error) {
			summarizeCalls++
			if allowSuccess {
				return "summary", nil
			}
			cancel()
			return "", ctx.Err()
		},
	})
	session, err := manager.Open(context.Background(), agent.ConversationRef{RunID: uuid.New()})
	if err != nil {
		t.Fatalf("open volatile session: %v", err)
	}
	for turn := 0; turn < 4; turn++ {
		durableRecord(t, session, agent.TextMessage(agent.RoleUser, fmt.Sprintf("question-%d", turn)))
		durableRecord(t, session, agent.TextMessage(agent.RoleAssistant, fmt.Sprintf("answer-%d", turn)))
	}
	envelope := agent.PromptEnvelope{
		Request:       agent.ChatCompletionRequest{Model: "contract-model"},
		ContextLimit:  100,
		OutputReserve: 10,
	}
	for attempt := 0; attempt < 3; attempt++ {
		ctx, cancelFn := context.WithCancel(context.Background())
		cancel = cancelFn
		_, err = session.Prepare(ctx, envelope)
		cancelFn()
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("canceled attempt %d error = %v, want context.Canceled", attempt+1, err)
		}
	}

	allowSuccess = true
	prepared, err := session.Prepare(context.Background(), envelope)
	if err != nil {
		t.Fatalf("valid compaction after cancellations: %v", err)
	}
	if prepared.Report.Action != agent.ContextPrepareCompacted {
		t.Fatalf("valid retry action = %q, want compacted", prepared.Report.Action)
	}
	if summarizeCalls != 4 {
		t.Fatalf("summarizer calls = %d, want one per attempt", summarizeCalls)
	}
}

func TestContextSessionRecovery_HistoryConflictReloadsWinnerBeforeReturning(t *testing.T) {
	store, ref, db := newDurableContextFixture(t)
	manager := NewManager(Options{
		Store:         store,
		ContextLimit:  1_000,
		OutputReserve: 10,
		CountPrompt: func(request agent.ChatCompletionRequest) int {
			return len(request.Messages)
		},
	})
	bootstrap := durableOpen(t, manager, ref)
	durableRecord(t, bootstrap, agent.TextMessage(agent.RoleUser, "baseline-question"))
	durableRecord(t, bootstrap, agent.TextMessage(agent.RoleAssistant, "baseline-answer"))
	winner := durableOpen(t, manager, ref)
	loser := durableOpen(t, manager, ref)

	durableRecord(t, winner, agent.TextMessage(agent.RoleUser, "winner-question"))
	durableRecord(t, winner, agent.TextMessage(agent.RoleAssistant, "winner-visible"))
	loserMessage := agent.TextMessage(agent.RoleUser, "loser-hidden")
	err := loser.Record(context.Background(), agent.TrajectoryEntry{Message: &loserMessage})
	if !errors.Is(err, agent.ErrHistoryConflict) {
		t.Fatalf("loser error = %v, want ErrHistoryConflict", err)
	}
	if got := durableConversationMessageCount(t, db, *ref.ConversationID); got != 4 {
		t.Fatalf("rows after CAS conflict = %d, want winner only", got)
	}

	prepared, err := loser.Prepare(context.Background(), agent.PromptEnvelope{
		Request:       agent.ChatCompletionRequest{Model: "contract-model"},
		ContextLimit:  1_000,
		OutputReserve: 10,
	})
	if err != nil {
		t.Fatalf("prepare after conflict reload: %v", err)
	}
	if !recoveryContainsText(prepared.Request.Messages, "winner-visible") {
		t.Fatal("reloaded session does not contain the winning message")
	}
	if recoveryContainsText(prepared.Request.Messages, "loser-hidden") {
		t.Fatal("reloaded session retained the losing message")
	}
}

func recoveryContainsText(messages []agent.Message, needle string) bool {
	for _, message := range messages {
		if agent.ExtractText(message.Content) == needle {
			return true
		}
	}
	return false
}
