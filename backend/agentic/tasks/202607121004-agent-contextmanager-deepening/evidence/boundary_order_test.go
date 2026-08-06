//go:build legacy_contextmanager_evidence

package main

import (
	"reflect"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/agent/contextmanager"
)

func TestProductionBoundaryOrderDropsKeptRecentOnResume(t *testing.T) {
	db := newEvidenceConversationDB(t)
	store := agent.NewConversationStore(db)
	conversationID := uuid.New()
	userID := uuid.New()
	if _, err := store.GetOrCreateConversationByID(conversationID, "cody", nil, userID); err != nil {
		t.Fatalf("create conversation: %v", err)
	}

	appendText := func(role agent.Role, text string) {
		t.Helper()
		if _, err := store.AppendMessage(conversationID, role, agent.TextMessage(role, text).Content, nil, false, ""); err != nil {
			t.Fatalf("append %s: %v", text, err)
		}
	}
	appendText(agent.RoleUser, "older-user")
	appendText(agent.RoleAssistant, "older-assistant")
	appendText(agent.RoleUser, "kept-recent-user")
	appendText(agent.RoleAssistant, "kept-recent-assistant")

	// This is the production loop order: persist the new boundary at the current
	// leaf after Compactor has selected recent groups only in memory.
	boundary := contextmanager.NewBoundaryMessage("summary-of-older-only", contextmanager.CompactMetadata{
		Type:             "auto",
		SummarizedGroups: 1,
	})
	if _, err := store.AppendMessage(conversationID, agent.RoleSystem, boundary.Content, nil, false, ""); err != nil {
		t.Fatalf("append boundary: %v", err)
	}

	loaded, err := store.LoadHistory(conversationID)
	if err != nil {
		t.Fatalf("load history: %v", err)
	}
	resumed := contextmanager.MessagesAfterCompactBoundary(loaded)

	if containsText(resumed, "kept-recent-user") || containsText(resumed, "kept-recent-assistant") {
		t.Fatalf("evidence invalid: recent messages unexpectedly survived: %+v", resumed)
	}
	t.Logf("persisted=%d resumed=%d; kept recent groups disappeared after the tail boundary", len(loaded), len(resumed))
}

func containsText(messages []agent.Message, expected string) bool {
	for _, message := range messages {
		for _, block := range message.Content {
			if block.Text == expected {
				return true
			}
		}
	}
	return false
}

func newEvidenceConversationDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{DisableForeignKeyConstraintWhenMigrating: true})
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("get sql db: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)
	db.Callback().Create().Before("gorm:create").Register("evidence_generate_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			field := tx.Statement.ReflectValue.FieldByName("ID")
			if field.IsValid() && field.Type() == reflect.TypeOf(uuid.UUID{}) && field.Interface().(uuid.UUID) == uuid.Nil {
				field.Set(reflect.ValueOf(uuid.New()))
			}
		}
	})
	for _, ddl := range []string{
		`CREATE TABLE conversations (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, surface TEXT NOT NULL DEFAULT '', entity_id TEXT, title TEXT DEFAULT '', leaf_id TEXT, last_message_at DATETIME, created_at DATETIME, updated_at DATETIME)`,
		`CREATE TABLE conversation_messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, parent_id TEXT, role TEXT NOT NULL DEFAULT '', content BLOB, is_sidechain INTEGER NOT NULL DEFAULT 0, agent_id TEXT DEFAULT '', created_at DATETIME)`,
	} {
		if err := db.Exec(ddl).Error; err != nil {
			t.Fatalf("create table: %v", err)
		}
	}
	return db
}
