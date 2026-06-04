package agent

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// AdvisorEngine wraps the core Engine to provide global (non-project-scoped) advisor capabilities.
// It manages advisor conversations, global memory, and platform-level tools.
type AdvisorEngine struct {
	engine    *Engine
	db        *gorm.DB
	globalMem *GlobalMemoryStore
}

const (
	publicAdvisorUserIDString    = "00000000-0000-0000-0000-0000000000a1"
	publicAdvisorUserEmail       = "anonymous@public.local"
	publicAdvisorUserDisplayName = "访客"
	publicAdvisorUserPassword    = "anonymous-public-password-2026"
)

var publicAdvisorUserID = uuid.MustParse(publicAdvisorUserIDString)

// NewAdvisorEngine creates an advisor engine.
func NewAdvisorEngine(engine *Engine, db *gorm.DB, globalMem *GlobalMemoryStore) *AdvisorEngine {
	if _, err := ensurePublicAdvisorUser(db); err != nil {
		slog.Warn("advisor: failed to ensure public advisor user", "error", err)
	}

	return &AdvisorEngine{
		engine:    engine,
		db:        db,
		globalMem: globalMem,
	}
}

// Chat sends a message in an advisor conversation and starts an agent session.
// Returns the session ID for SSE streaming. refs/command carry the shared
// Composer's structured `@` 引用 / `/` 命令 (ADR 0015 §三-bis / 切片 3 Cody);
// both may be nil for plain messages (向后兼容).
func (a *AdvisorEngine) Chat(ctx context.Context, userID uuid.UUID, conversationID *uuid.UUID, message string, pageContext string, refs []Reference, command *CommandInvocation) (uuid.UUID, uuid.UUID, error) {
	// Get or create conversation. A non-nil conversationID that no longer
	// resolves — e.g. the client persisted an id whose row was since removed
	// (database re-init, manual cleanup) — is NOT a hard error: we fall back
	// to starting a fresh conversation so the user can always send a message.
	var convID uuid.UUID
	if conversationID != nil && *conversationID != uuid.Nil {
		var conv models.AdvisorConversation
		if err := a.db.First(&conv, "id = ? AND user_id = ?", *conversationID, userID).Error; err == nil {
			convID = conv.ID
		} else {
			slog.Warn("advisor: conversation not found, starting a new one",
				"conversation_id", conversationID.String(), "user_id", userID.String())
		}
	}
	if convID == uuid.Nil {
		conv := models.AdvisorConversation{
			UserID: userID,
			Title:  advisorTruncate(message, 100),
		}
		if err := a.db.Create(&conv).Error; err != nil {
			return uuid.Nil, uuid.Nil, fmt.Errorf("create conversation: %w", err)
		}
		convID = conv.ID
	}

	// Single-write (ADR 0016 §一/二, task step 6c): the unified conversation store
	// (written by the loop via persistMessage) is the SOLE message writer now. We no
	// longer dual-write the user/assistant messages into advisor_messages — the loop
	// persists the user turn (RoleUser) and the final assistant turn (RoleAssistant,
	// whose ExtractText == session.Result), and the read path (GetConversation) sources
	// from the unified store.
	now := time.Now().UTC()

	// Head-row 收口 (ADR 0016 头行迁移, task step 7): maintain the conversation HEAD
	// (title + recency) in the unified store so List/Get/Delete read from there. We do
	// this BEFORE starting the session so the head exists with a title before the loop's
	// GetOrCreateConversationByID (which creates head rows WITHOUT a title) runs. We
	// still dual-write the legacy advisor_conversations head this round (additive,
	// rollback-safe; the unified head is the new read source).
	if store := a.engine.ConversationStore(); store != nil {
		if err := store.UpsertConversationHead(convID, "cody", nil, userID, advisorTruncate(message, 100)); err != nil {
			slog.Warn("advisor: upsert unified conversation head failed",
				"conversation_id", convID.String(), "error", err)
		}
	}
	a.db.Model(&models.AdvisorConversation{}).Where("id = ?", convID).
		Update("last_message_at", &now)

	// Start agent session (no project binding)
	options := map[string]string{
		"conversation_id": convID.String(),
	}
	if pageContext != "" {
		options["page_context"] = pageContext
	}

	sessionID, err := a.engine.RunAdvisorChatWithContext(ctx, userID, message, refs, command, options)
	if err != nil {
		return uuid.Nil, uuid.Nil, fmt.Errorf("start advisor session: %w", err)
	}

	return sessionID, convID, nil
}

// PublicChat starts a public advisor session without persisting conversation history.
// It uses an internal anonymous user and a restricted public advisor option profile.
// refs/command carry the shared Composer payload; hydration is owner-scoped to the
// anonymous public user, so a guest can only `@` resources owned by that public user
// (effectively none) — references from a guest resolve away safely.
func (a *AdvisorEngine) PublicChat(ctx context.Context, message string, pageContext string, refs []Reference, command *CommandInvocation) (uuid.UUID, error) {
	publicUserID, err := ensurePublicAdvisorUser(a.db)
	if err != nil {
		return uuid.Nil, fmt.Errorf("ensure public advisor user: %w", err)
	}

	options := map[string]string{
		"advisor_mode":        "true",
		"public_advisor_mode": "true",
		"skill_allowed_tools": "",
	}
	if pageContext != "" {
		options["page_context"] = pageContext
	}

	sessionID, err := a.engine.RunAdvisorChatWithContext(ctx, publicUserID, message, refs, command, options)
	if err != nil {
		return uuid.Nil, fmt.Errorf("start public advisor session: %w", err)
	}

	return sessionID, nil
}

// codyHeadToAdvisor projects a unified Conversation head onto the legacy
// AdvisorConversation shape the advisor API returns, so switching the read source to
// the unified store keeps the response JSON byte-compatible (frontend uses
// id/title/last_message_at/created_at; extra unified fields are simply not projected).
func codyHeadToAdvisor(c models.Conversation) models.AdvisorConversation {
	return models.AdvisorConversation{
		ID:            c.ID,
		UserID:        c.UserID,
		Title:         c.Title,
		LastMessageAt: c.LastMessageAt,
		CreatedAt:     c.CreatedAt,
		UpdatedAt:     c.UpdatedAt,
	}
}

// ListConversations returns recent conversations for a user.
//
// Head-row 收口 (ADR 0016 头行迁移, task step 7): the conversation list is sourced
// from the unified store (surface=cody, title + recency maintained by Chat's
// UpsertConversationHead), falling back to the legacy advisor_conversations table only
// when the unified store is unavailable.
func (a *AdvisorEngine) ListConversations(userID uuid.UUID, limit int) ([]models.AdvisorConversation, error) {
	if store := a.engine.ConversationStore(); store != nil {
		if convs, err := store.ListConversationsBySurface("cody", userID, limit); err == nil {
			out := make([]models.AdvisorConversation, len(convs))
			for i, c := range convs {
				out[i] = codyHeadToAdvisor(c)
			}
			return out, nil
		} else {
			slog.Warn("advisor: unified conversation list failed, falling back to legacy table", "error", err)
		}
	}
	var convs []models.AdvisorConversation
	err := a.db.Where("user_id = ?", userID).
		Order("COALESCE(last_message_at, created_at) DESC").
		Limit(limit).
		Find(&convs).Error
	return convs, err
}

// GetConversation returns a conversation with its messages.
//
// Read path (ADR 0016 §一/二; task step 6a): the unified conversation store is the
// single source of truth. We source history from it (full-fidelity tree flattened to
// display bubbles via LoadDisplayMessages) and fall back to the legacy
// advisor_messages table only when the unified store has nothing for this
// conversation — i.e. pre-double-write history not yet backfilled. The fallback keeps
// this strictly no-downgrade even before the backfill migration has run.
func (a *AdvisorEngine) GetConversation(userID, convID uuid.UUID) (*models.AdvisorConversation, []models.AdvisorMessage, error) {
	store := a.engine.ConversationStore()

	// Head (ADR 0016 头行迁移, step 7): owner-checked from the unified store, falling
	// back to the legacy advisor_conversations head. 404 when neither has it.
	var conv *models.AdvisorConversation
	if store != nil {
		if uc, err := store.GetOwnedConversation(convID, userID); err == nil {
			head := codyHeadToAdvisor(*uc)
			conv = &head
		}
	}
	if conv == nil {
		var legacy models.AdvisorConversation
		if err := a.db.First(&legacy, "id = ? AND user_id = ?", convID, userID).Error; err != nil {
			return nil, nil, fmt.Errorf("conversation not found")
		}
		conv = &legacy
	}

	// Messages (step 6a): unified store is the source; fall back to legacy
	// advisor_messages only for pre-double-write history not yet backfilled.
	if store != nil {
		if msgs, err := store.LoadDisplayMessages(convID); err == nil && len(msgs) > 0 {
			return conv, msgs, nil
		} else if err != nil {
			slog.Warn("advisor: unified history read failed, falling back to legacy table",
				"conversation_id", convID.String(), "error", err)
		}
	}
	var msgs []models.AdvisorMessage
	err := a.db.Where("conversation_id = ?", convID).
		Order("created_at ASC").
		Find(&msgs).Error
	return conv, msgs, err
}

// DeleteConversation deletes a conversation and its messages.
//
// Head-row 收口 (step 7): delete the unified head (Message rows cascade via FK) since
// the list now reads from there; also delete the legacy advisor_conversations head so
// the dual-written copy doesn't linger. "Found" = removed from either store.
func (a *AdvisorEngine) DeleteConversation(userID, convID uuid.UUID) error {
	var affected int64
	if store := a.engine.ConversationStore(); store != nil {
		n, err := store.DeleteOwnedConversation(convID, userID)
		if err != nil {
			return err
		}
		affected += n
	}
	result := a.db.Where("id = ? AND user_id = ?", convID, userID).Delete(&models.AdvisorConversation{})
	if result.Error != nil {
		return result.Error
	}
	affected += result.RowsAffected
	if affected == 0 {
		return fmt.Errorf("conversation not found")
	}
	return nil
}

// SubscribeSession delegates to the engine's event broadcaster.
func (a *AdvisorEngine) SubscribeSession(sessionID uuid.UUID) chan Event {
	return a.engine.SubscribeSession(sessionID)
}

// UnsubscribeSession delegates to the engine's event broadcaster.
func (a *AdvisorEngine) UnsubscribeSession(sessionID uuid.UUID, ch chan Event) {
	a.engine.UnsubscribeSession(sessionID, ch)
}

// GlobalMemory returns the global memory store for API access.
func (a *AdvisorEngine) GlobalMemory() *GlobalMemoryStore {
	return a.globalMem
}

// Engine returns the underlying engine for SSE streaming etc.
func (a *AdvisorEngine) Engine() *Engine {
	return a.engine
}

// advisorTruncate truncates a string to maxLen runes.
func advisorTruncate(s string, maxLen int) string {
	runes := []rune(s)
	if len(runes) <= maxLen {
		return s
	}
	return string(runes[:maxLen]) + "..."
}

func ensurePublicAdvisorUser(db *gorm.DB) (uuid.UUID, error) {
	if db == nil {
		return uuid.Nil, errors.New("database is nil")
	}

	var user models.User
	if err := db.First(&user, "id = ?", publicAdvisorUserID).Error; err == nil {
		return publicAdvisorUserID, nil
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return uuid.Nil, err
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(publicAdvisorUserPassword), bcrypt.DefaultCost)
	if err != nil {
		return uuid.Nil, err
	}

	newUser := models.User{
		ID:           publicAdvisorUserID,
		Email:        publicAdvisorUserEmail,
		PasswordHash: string(hash),
		DisplayName:  publicAdvisorUserDisplayName,
	}

	if err := db.Create(&newUser).Error; err != nil {
		if err := db.First(&user, "id = ?", publicAdvisorUserID).Error; err == nil {
			return publicAdvisorUserID, nil
		}
		return uuid.Nil, err
	}

	slog.Info("advisor: public advisor user ensured", "user_id", publicAdvisorUserIDString, "email", publicAdvisorUserEmail)
	return publicAdvisorUserID, nil
}
