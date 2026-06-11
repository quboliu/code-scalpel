package agent

import (
	"context"
	"errors"
	"fmt"
	"log/slog"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// CodyEngine wraps the core Engine to provide global (non-project-scoped) Cody capabilities.
// It manages Cody conversations, global memory, and platform-level tools.
type CodyEngine struct {
	engine    *Engine
	db        *gorm.DB
	globalMem *GlobalMemoryStore
}

const (
	publicCodyUserIDString    = "00000000-0000-0000-0000-0000000000a1"
	publicCodyUserEmail       = "anonymous@public.local"
	publicCodyUserDisplayName = "访客"
	publicCodyUserPassword    = "anonymous-public-password-2026"
)

var publicCodyUserID = uuid.MustParse(publicCodyUserIDString)

// NewCodyEngine creates a Cody engine.
func NewCodyEngine(engine *Engine, db *gorm.DB, globalMem *GlobalMemoryStore) *CodyEngine {
	if _, err := ensurePublicCodyUser(db); err != nil {
		slog.Warn("cody: failed to ensure public Cody user", "error", err)
	}

	return &CodyEngine{
		engine:    engine,
		db:        db,
		globalMem: globalMem,
	}
}

// Chat sends a message in a Cody conversation and starts an agent session.
// Returns the session ID for SSE streaming. refs/command carry the shared
// Composer's structured `@` 引用 / `/` 命令 (ADR 0015 §三-bis / 切片 3 Cody);
// both may be nil for plain messages (向后兼容).
func (a *CodyEngine) Chat(ctx context.Context, userID uuid.UUID, conversationID *uuid.UUID, message string, pageContext string, refs []Reference, command *CommandInvocation) (uuid.UUID, uuid.UUID, error) {
	// Get or create conversation. A non-nil conversationID that no longer
	// resolves — e.g. the client persisted an id whose row was since removed
	// (database re-init, manual cleanup) — is NOT a hard error: we fall back
	// to starting a fresh conversation so the user can always send a message.
	// Head store: the unified conversation store is the SOLE head store now (ADR 0016
	// Step 8 退役旧路 — advisor_conversations dropped). Resolve an existing head or mint
	// a fresh conversation id; the head row itself is created/maintained by
	// UpsertConversationHead below.
	store := a.engine.ConversationStore()
	var convID uuid.UUID
	if conversationID != nil && *conversationID != uuid.Nil && store != nil {
		// A non-nil convID that no longer resolves (db re-init, manual cleanup) is NOT a
		// hard error: fall through to a fresh conversation so the user can always send.
		if uc, err := store.GetOwnedConversation(*conversationID, userID); err == nil {
			convID = uc.ID
		} else {
			slog.Warn("cody: conversation not found, starting a new one",
				"conversation_id", conversationID.String(), "user_id", userID.String())
		}
	}
	if convID == uuid.Nil {
		convID = uuid.New()
	}

	// Single-write (ADR 0016 §一/二, task step 6c): the unified conversation store
	// (written by the loop via persistMessage) is the SOLE message writer now.
	// UpsertConversationHead also bumps last_message_at.
	if store != nil {
		if err := store.UpsertConversationHead(convID, "cody", nil, userID, codyTruncate(message, 100)); err != nil {
			slog.Warn("cody: upsert unified conversation head failed",
				"conversation_id", convID.String(), "error", err)
		}
	}

	// Start agent session (no project binding)
	options := map[string]string{
		"conversation_id": convID.String(),
	}
	if pageContext != "" {
		options["page_context"] = pageContext
	}

	sessionID, err := a.engine.RunCodyChatWithContext(ctx, userID, message, refs, command, options)
	if err != nil {
		return uuid.Nil, uuid.Nil, fmt.Errorf("start cody session: %w", err)
	}

	return sessionID, convID, nil
}

// PublicChat starts a public Cody session without persisting conversation history.
// It uses an internal anonymous user and a restricted public Cody option profile.
// refs/command carry the shared Composer payload; hydration is owner-scoped to the
// anonymous public user, so a guest can only `@` resources owned by that public user
// (effectively none) — references from a guest resolve away safely.
func (a *CodyEngine) PublicChat(ctx context.Context, message string, pageContext string, refs []Reference, command *CommandInvocation) (uuid.UUID, error) {
	publicUserID, err := ensurePublicCodyUser(a.db)
	if err != nil {
		return uuid.Nil, fmt.Errorf("ensure public Cody user: %w", err)
	}

	options := map[string]string{
		"cody_mode":           "true",
		"public_cody_mode":    "true",
		"skill_allowed_tools": "",
	}
	if pageContext != "" {
		options["page_context"] = pageContext
	}

	sessionID, err := a.engine.RunCodyChatWithContext(ctx, publicUserID, message, refs, command, options)
	if err != nil {
		return uuid.Nil, fmt.Errorf("start public Cody session: %w", err)
	}

	return sessionID, nil
}

// ListConversations returns recent conversations for a user.
//
// Head-row 收口 (ADR 0016 头行迁移, task step 7/8): the conversation list is sourced
// solely from the unified store (surface=cody, title + recency maintained by Chat's
// UpsertConversationHead). The legacy advisor_conversations table was dropped (Step 8),
// so there is no longer a fallback; an unwired store yields an empty list.
func (a *CodyEngine) ListConversations(userID uuid.UUID, limit int) ([]models.Conversation, error) {
	store := a.engine.ConversationStore()
	if store == nil {
		return []models.Conversation{}, nil
	}
	convs, err := store.ListConversationsBySurface("cody", userID, limit)
	if err != nil {
		return nil, fmt.Errorf("list conversations: %w", err)
	}
	return convs, nil
}

// GetConversation returns a conversation with its messages.
//
// Read path (ADR 0016 §一/二): the unified conversation store is the single
// source of truth. The legacy advisor_messages table was dropped (Step 5).
func (a *CodyEngine) GetConversation(userID, convID uuid.UUID) (*models.Conversation, []CodyMessage, error) {
	store := a.engine.ConversationStore()
	if store == nil {
		return nil, nil, fmt.Errorf("conversation not found")
	}
	conv, err := store.GetOwnedConversation(convID, userID)
	if err != nil {
		return nil, nil, fmt.Errorf("conversation not found")
	}

	msgs, err := LoadCodyDisplayMessages(store, convID)
	if err != nil {
		return nil, nil, fmt.Errorf("load conversation history: %w", err)
	}
	return conv, msgs, nil
}

// DeleteConversation deletes a conversation and its messages.
func (a *CodyEngine) DeleteConversation(userID, convID uuid.UUID) error {
	store := a.engine.ConversationStore()
	if store == nil {
		return fmt.Errorf("conversation not found")
	}
	affected, err := store.DeleteOwnedConversation(convID, userID)
	if err != nil {
		return err
	}
	if affected == 0 {
		return fmt.Errorf("conversation not found")
	}
	return nil
}

// SubscribeSession delegates to the engine's event broadcaster.
func (a *CodyEngine) SubscribeSession(sessionID uuid.UUID) chan Event {
	return a.engine.SubscribeSession(sessionID)
}

// UnsubscribeSession delegates to the engine's event broadcaster.
func (a *CodyEngine) UnsubscribeSession(sessionID uuid.UUID, ch chan Event) {
	a.engine.UnsubscribeSession(sessionID, ch)
}

// GlobalMemory returns the global memory store for API assets.
func (a *CodyEngine) GlobalMemory() *GlobalMemoryStore {
	return a.globalMem
}

// Engine returns the underlying engine for SSE streaming etc.
func (a *CodyEngine) Engine() *Engine {
	return a.engine
}

// codyTruncate truncates a string to maxLen runes.
func codyTruncate(s string, maxLen int) string {
	runes := []rune(s)
	if len(runes) <= maxLen {
		return s
	}
	return string(runes[:maxLen]) + "..."
}

func ensurePublicCodyUser(db *gorm.DB) (uuid.UUID, error) {
	if db == nil {
		return uuid.Nil, errors.New("database is nil")
	}

	var user models.User
	if err := db.First(&user, "id = ?", publicCodyUserID).Error; err == nil {
		return publicCodyUserID, nil
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return uuid.Nil, err
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(publicCodyUserPassword), bcrypt.DefaultCost)
	if err != nil {
		return uuid.Nil, err
	}

	newUser := models.User{
		ID:           publicCodyUserID,
		Email:        publicCodyUserEmail,
		PasswordHash: string(hash),
		DisplayName:  publicCodyUserDisplayName,
	}

	if err := db.Create(&newUser).Error; err != nil {
		if err := db.First(&user, "id = ?", publicCodyUserID).Error; err == nil {
			return publicCodyUserID, nil
		}
		return uuid.Nil, err
	}

	slog.Info("cody: public Cody user ensured", "user_id", publicCodyUserIDString, "email", publicCodyUserEmail)
	return publicCodyUserID, nil
}
