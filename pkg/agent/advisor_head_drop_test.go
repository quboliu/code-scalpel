package agent

import (
	"testing"

	"github.com/google/uuid"
)

// newAdvisorEngineNoLegacyTable builds an AdvisorEngine whose only head store is the
// unified ConversationStore, on a DB that has NO advisor_conversations table (mirroring
// the post-Step-8 state where the legacy head table is dropped). It proves the advisor
// head read/write paths never touch advisor_conversations. We construct the struct
// directly (not NewAdvisorEngine) to skip the public-user bootstrap, which needs a users
// table the conversation test DB doesn't carry.
func newAdvisorEngineNoLegacyTable(t *testing.T) (*AdvisorEngine, *ConversationStore) {
	t.Helper()
	db := newConversationTestDB(t) // creates conversations + conversation_messages only
	store := NewConversationStore(db)

	engine, _ := newIntegrationEngine(t, &integrationChatLLM{}, 50)
	engine.SetConversationMemory(store, nil, nil) // wires ConversationStore(); closures unused on head paths

	adv := &AdvisorEngine{engine: engine, db: db, globalMem: nil}
	return adv, store
}

// TestAdvisorHead_NoLegacyTable_ListGetDelete is the Step-8 regression seam: with the
// legacy advisor_conversations table absent, the advisor List/Get/Delete head paths must
// work purely off the unified store — no fallback query against a missing table.
func TestAdvisorHead_NoLegacyTable_ListGetDelete(t *testing.T) {
	adv, store := newAdvisorEngineNoLegacyTable(t)
	userID := uuid.New()
	convID := uuid.New()

	// Seed a head the way Chat does (UpsertConversationHead), plus one message so the
	// detail path has history to flatten.
	if err := store.UpsertConversationHead(convID, "cody", nil, userID, "重构 advisor 头表"); err != nil {
		t.Fatalf("seed head: %v", err)
	}
	if _, err := store.AppendMessage(convID, RoleUser, []ContentBlock{{Type: "text", Text: "你好"}}, nil, false, ""); err != nil {
		t.Fatalf("seed message: %v", err)
	}

	// List: sourced from the unified store (surface=cody), owner-scoped.
	convs, err := adv.ListConversations(userID, 50)
	if err != nil {
		t.Fatalf("ListConversations: %v", err)
	}
	if len(convs) != 1 || convs[0].ID != convID {
		t.Fatalf("ListConversations: want 1 head %s, got %+v", convID, convs)
	}
	if convs[0].Title != "重构 advisor 头表" {
		t.Errorf("title: got %q", convs[0].Title)
	}

	// Get: head from the unified store, owner-checked, with flattened history.
	head, msgs, err := adv.GetConversation(userID, convID)
	if err != nil {
		t.Fatalf("GetConversation: %v", err)
	}
	if head == nil || head.ID != convID {
		t.Fatalf("GetConversation head: got %+v", head)
	}
	if len(msgs) == 0 {
		t.Errorf("GetConversation: expected seeded history, got none")
	}

	// Owner isolation: a different user cannot read the head (404).
	if _, _, err := adv.GetConversation(uuid.New(), convID); err == nil {
		t.Errorf("GetConversation: foreign user must 404")
	}

	// Delete: removes the unified head; a subsequent Get 404s.
	if err := adv.DeleteConversation(userID, convID); err != nil {
		t.Fatalf("DeleteConversation: %v", err)
	}
	if _, _, err := adv.GetConversation(userID, convID); err == nil {
		t.Errorf("GetConversation after delete must 404")
	}
	// Deleting a non-existent head reports not found.
	if err := adv.DeleteConversation(userID, convID); err == nil {
		t.Errorf("DeleteConversation of missing head must error")
	}
}

// TestAdvisorHead_NilStore_DegradesGracefully asserts that without a wired unified store
// (legacy single-turn mode) the head paths degrade without touching any legacy table:
// List is empty, Get/Delete report not found — never a panic or a missing-table query.
func TestAdvisorHead_NilStore_DegradesGracefully(t *testing.T) {
	engine, _ := newIntegrationEngine(t, &integrationChatLLM{}, 50) // no SetConversationMemory → ConversationStore()==nil
	adv := &AdvisorEngine{engine: engine, db: nil, globalMem: nil}
	userID, convID := uuid.New(), uuid.New()

	if convs, err := adv.ListConversations(userID, 50); err != nil || len(convs) != 0 {
		t.Fatalf("ListConversations nil store: want empty/no-error, got %v err=%v", convs, err)
	}
	if _, _, err := adv.GetConversation(userID, convID); err == nil {
		t.Errorf("GetConversation nil store must report not found")
	}
	if err := adv.DeleteConversation(userID, convID); err == nil {
		t.Errorf("DeleteConversation nil store must report not found")
	}
}
