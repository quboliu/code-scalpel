package bootstrap

import (
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func newNoLegacyTableDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	return db
}

// TestBackfills_SkipWhenLegacyTableAbsent is the Step-8 guard regression: once
// advisor_conversations is dropped, the two historical backfills must short-circuit on
// the HasTable guard instead of erroring against a missing table — otherwise every server
// startup after the drop would log a query failure (their candidate/UPDATE queries read
// advisor_conversations unconditionally).
func TestBackfills_SkipWhenLegacyTableAbsent(t *testing.T) {
	db := newNoLegacyTableDB(t) // no advisor_conversations table at all

	if db.Migrator().HasTable("advisor_conversations") {
		t.Fatal("precondition: advisor_conversations must be absent")
	}

	if err := BackfillAdvisorToUnified(db); err != nil {
		t.Errorf("BackfillAdvisorToUnified must no-op when legacy table absent, got %v", err)
	}
	if err := BackfillCodyConversationTitles(db); err != nil {
		t.Errorf("BackfillCodyConversationTitles must no-op when legacy table absent, got %v", err)
	}
}

// TestDropAdvisorConversationsTable_Idempotent asserts the drop is a safe no-op when the
// table is already absent (IF EXISTS), so repeated startups never fail.
func TestDropAdvisorConversationsTable_Idempotent(t *testing.T) {
	db := newNoLegacyTableDB(t)
	if err := DropAdvisorConversationsTable(db); err != nil {
		t.Errorf("DropAdvisorConversationsTable must be idempotent (IF EXISTS), got %v", err)
	}
	// Second run is still a no-op.
	if err := DropAdvisorConversationsTable(db); err != nil {
		t.Errorf("DropAdvisorConversationsTable second run, got %v", err)
	}
}
