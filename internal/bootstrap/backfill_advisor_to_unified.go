package bootstrap

import (
	"encoding/json"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// legacyAdvisorConversation is a local read-only struct for querying the
// advisor_conversations table during backfill. The GORM model was removed
// (internal/models/advisor.go deleted); this local copy covers the one
// remaining read path that is guarded by HasTable and skipped once the table
// is dropped.
type legacyAdvisorConversation struct {
	ID            uuid.UUID  `gorm:"column:id"`
	UserID        uuid.UUID  `gorm:"column:user_id"`
	Title         string     `gorm:"column:title"`
	LastMessageAt *time.Time `gorm:"column:last_message_at"`
	CreatedAt     time.Time  `gorm:"column:created_at"`
}

func (legacyAdvisorConversation) TableName() string { return "advisor_conversations" }

// legacyAdvisorMessage is a local read-only struct for querying the
// advisor_messages table during backfill.
type legacyAdvisorMessage struct {
	ID             uuid.UUID `gorm:"column:id"`
	ConversationID uuid.UUID `gorm:"column:conversation_id"`
	Role           string    `gorm:"column:role"`
	Content        string    `gorm:"column:content"`
	CreatedAt      time.Time `gorm:"column:created_at"`
}

func (legacyAdvisorMessage) TableName() string { return "advisor_messages" }

// BackfillAdvisorToUnified migrates historical Cody (advisor) conversation history
// from the legacy advisor_messages table into the unified conversation store
// (conversations + messages), so the advisor read path — which now sources history
// from the unified store (ADR 0016 §一/二, task step 6a) — also serves pre-double-write
// conversations.
//
// Identity is 1:1: the unified Conversation reuses the AdvisorConversation.ID
// (advisor.go:Chat passes it as conversation_id). Surface is "cody", entity is nil
// (Cody global surface). Each non-empty AdvisorMessage becomes one unified Message
// with a single {type:"text"} content block, chained via parent_id in created_at
// order; the conversation's leaf_id is set to the last message.
//
// IDEMPOTENT: only conversations whose unified row has no messages (leaf_id IS NULL,
// or no row at all) are backfilled. After double-write populated a conversation, or
// after a prior backfill, leaf_id is non-nil and the conversation is skipped — so
// repeated startups are cheap and never duplicate. Does NOT touch advisor_messages
// (kept as a dormant fallback per the "渐进收口,不删表" decision).
func BackfillAdvisorToUnified(db *gorm.DB) error {
	// The legacy advisor_conversations table was dropped (ADR 0016 Step 8). Once it is
	// gone this backfill has nothing to source from; skip cleanly so startup never errors
	// querying a missing table. (advisor_messages had no such guard because its only query
	// is gated on candidates, which become empty after backfill; the candidate query here
	// reads advisor_conversations unconditionally, so it needs an explicit guard.)
	if !db.Migrator().HasTable("advisor_conversations") {
		slog.Info("BackfillAdvisorToUnified: legacy advisor_conversations absent — skipping")
		return nil
	}
	// Candidate legacy conversations: those without a populated unified conversation.
	// A unified Conversation with a non-nil leaf_id already has messages (via
	// double-write or a prior backfill) → skip.
	var legacy []legacyAdvisorConversation
	if err := db.
		Where(`id NOT IN (SELECT id FROM conversations WHERE leaf_id IS NOT NULL)`).
		Find(&legacy).Error; err != nil {
		return err
	}
	if len(legacy) == 0 {
		slog.Info("BackfillAdvisorToUnified: nothing to backfill")
		return nil
	}

	migrated := 0
	for i := range legacy {
		lc := legacy[i]
		if err := backfillOneAdvisorConversation(db, lc); err != nil {
			// Log and continue: one bad conversation must not block server startup
			// or the rest of the backfill. The advisor read path still falls back to
			// the legacy table for anything not migrated, so this is no-downgrade.
			slog.Warn("BackfillAdvisorToUnified: failed to migrate one conversation",
				"conversation_id", lc.ID.String(), "error", err)
			continue
		}
		migrated++
	}
	slog.Info("BackfillAdvisorToUnified: done", "candidates", len(legacy), "migrated", migrated)
	return nil
}

// BackfillCodyConversationTitles copies the conversation title from the legacy
// advisor_conversations head onto unified Conversation rows (surface=cody) whose title
// is still empty. The loop's GetOrCreateConversationByID creates head rows WITHOUT a
// title, so conversations created between the message-store cutover (step 6) and the
// head-row 收口 (step 7) have blank titles in the unified store; this one-time, idempotent
// pass backfills them so the conversation list shows proper titles. Never clobbers a
// non-empty title. Does NOT touch advisor_conversations. ADR 0016 头行迁移 step 7.
func BackfillCodyConversationTitles(db *gorm.DB) error {
	// Skip once advisor_conversations is dropped (ADR 0016 Step 8) — titles are already
	// backfilled into the unified store and there is no source table to read from.
	if !db.Migrator().HasTable("advisor_conversations") {
		slog.Info("BackfillCodyConversationTitles: legacy advisor_conversations absent — skipping")
		return nil
	}
	res := db.Exec(`
		UPDATE conversations c
		SET title = ac.title
		FROM advisor_conversations ac
		WHERE c.id = ac.id
		  AND c.surface = 'cody'
		  AND (c.title IS NULL OR c.title = '')
		  AND ac.title IS NOT NULL AND ac.title <> ''`)
	if res.Error != nil {
		return res.Error
	}
	slog.Info("BackfillCodyConversationTitles: done", "updated", res.RowsAffected)
	return nil
}

// DropAdvisorMessagesTable drops the legacy advisor_messages table (ADR 0016 Step 5,
// 退役旧路). Cody message history fully migrated to the unified conversation store
// (conversations + messages); a coverage check (every advisor_messages conversation
// has unified messages) gated this drop. Idempotent (IF EXISTS): a no-op after the
// first run. The AdvisorMessage Go struct is retained as the GetConversation display
// DTO; only the GORM-managed table is removed. Runs AFTER the backfills.
//
// NOTE: advisor_conversations (the conversation HEAD) is dropped separately by
// DropAdvisorConversationsTable (ADR 0016 Step 8), after its own coverage check.
func DropAdvisorMessagesTable(db *gorm.DB) error {
	if err := db.Exec(`DROP TABLE IF EXISTS advisor_messages`).Error; err != nil {
		return err
	}
	slog.Info("DropAdvisorMessagesTable: legacy advisor_messages table dropped (or already absent)")
	return nil
}

// DropAdvisorConversationsTable drops the legacy advisor_conversations head table (ADR
// 0016 Step 8, 退役旧路 — strangler 迁移最后收口). The conversation HEAD (title +
// recency) now lives solely in the unified store (conversations, surface=cody),
// maintained by advisor.go:Chat's UpsertConversationHead; ListConversations /
// GetConversation / DeleteConversation read/write only the unified store. A real-DB
// coverage check (every advisor_conversations head has a matching surface=cody
// conversation, 0 gaps) gated this drop. Idempotent (IF EXISTS): a no-op after the first
// run. The AdvisorConversation Go struct is retained as the advisor API display DTO
// (codyHeadToAdvisor projects unified heads onto it); only the GORM-managed table is
// removed. Runs AFTER the backfills (which are guarded by HasTable once the table is gone).
func DropAdvisorConversationsTable(db *gorm.DB) error {
	if err := db.Exec(`DROP TABLE IF EXISTS advisor_conversations`).Error; err != nil {
		return err
	}
	slog.Info("DropAdvisorConversationsTable: legacy advisor_conversations table dropped (or already absent)")
	return nil
}

func backfillOneAdvisorConversation(db *gorm.DB, lc legacyAdvisorConversation) error {
	var msgs []legacyAdvisorMessage
	if err := db.Where("conversation_id = ?", lc.ID).
		Order("created_at ASC").
		Find(&msgs).Error; err != nil {
		return err
	}
	// Build the unified rows in one transaction so a partial failure leaves the
	// conversation un-backfilled (leaf_id stays NULL → retried next startup).
	return db.Transaction(func(tx *gorm.DB) error {
		// Upsert the unified Conversation with the SAME id. If a row already exists
		// (leaf_id NULL — lazily created by the loop but never written), reuse it.
		var conv models.Conversation
		err := tx.First(&conv, "id = ?", lc.ID).Error
		if err == gorm.ErrRecordNotFound {
			conv = models.Conversation{
				ID:            lc.ID,
				UserID:        lc.UserID,
				Surface:       "cody",
				EntityID:      nil,
				Title:         lc.Title,
				LastMessageAt: lc.LastMessageAt,
				CreatedAt:     lc.CreatedAt,
			}
			if err := tx.Create(&conv).Error; err != nil {
				return err
			}
		} else if err != nil {
			return err
		}

		var parentID *uuid.UUID
		var lastID *uuid.UUID
		for i := range msgs {
			m := msgs[i]
			if m.Content == "" {
				continue // empty assistant placeholder
			}
			blocks := []map[string]string{{"type": "text", "text": m.Content}}
			raw, err := json.Marshal(blocks)
			if err != nil {
				return err
			}
			um := models.Message{
				ID:             uuid.New(),
				ConversationID: lc.ID,
				ParentID:       parentID,
				Role:           m.Role,
				Content:        string(raw),
				CreatedAt:      m.CreatedAt,
			}
			if err := tx.Create(&um).Error; err != nil {
				return err
			}
			id := um.ID
			parentID = &id
			lastID = &id
		}

		if lastID == nil {
			// No displayable messages — leave leaf_id NULL (will be retried, but
			// there is nothing to migrate; harmless).
			return nil
		}
		return tx.Model(&models.Conversation{}).
			Where("id = ?", lc.ID).
			Update("leaf_id", lastID).Error
	})
}
