package bootstrap

import (
	"encoding/json"
	"log/slog"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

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
	// Candidate legacy conversations: those without a populated unified conversation.
	// A unified Conversation with a non-nil leaf_id already has messages (via
	// double-write or a prior backfill) → skip.
	var legacy []models.AdvisorConversation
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
	for _, lc := range legacy {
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

func backfillOneAdvisorConversation(db *gorm.DB, lc models.AdvisorConversation) error {
	var msgs []models.AdvisorMessage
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
		for _, m := range msgs {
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
