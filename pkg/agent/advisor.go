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

	// Save user message
	now := time.Now().UTC()
	userMsg := models.AdvisorMessage{
		ConversationID: convID,
		Role:           "user",
		Content:        message,
		CreatedAt:      now,
	}
	if err := a.db.Create(&userMsg).Error; err != nil {
		return uuid.Nil, uuid.Nil, fmt.Errorf("save user message: %w", err)
	}

	// Update conversation last_message_at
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

	// Save assistant message metadata (will be updated when session completes)
	assistantMsg := models.AdvisorMessage{
		ConversationID: convID,
		Role:           "assistant",
		Content:        "", // Will be filled when session completes
		Metadata:       fmt.Sprintf(`{"session_id":"%s"}`, sessionID.String()),
		CreatedAt:      now,
	}
	if err := a.db.Create(&assistantMsg).Error; err != nil {
		slog.Warn("advisor: failed to save assistant message placeholder", "error", err)
	}

	// Background: listen for session completion and save result
	go a.saveResultOnCompletion(convID, assistantMsg.ID, sessionID)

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

// saveResultOnCompletion polls for session completion and saves the result as a message.
func (a *AdvisorEngine) saveResultOnCompletion(convID, msgID, sessionID uuid.UUID) {
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()
	timeout := time.After(10 * time.Minute)

	for {
		select {
		case <-ticker.C:
			session, err := a.engine.GetSession(sessionID)
			if err != nil {
				continue
			}
			if session.Status == "success" || session.Status == "failed" {
				content := session.Result
				if session.Status == "failed" {
					content = "Error: " + session.ErrorMsg
				}
				a.db.Model(&models.AdvisorMessage{}).Where("id = ?", msgID).
					Update("content", content)
				now := time.Now().UTC()
				a.db.Model(&models.AdvisorConversation{}).Where("id = ?", convID).
					Update("last_message_at", &now)
				return
			}
		case <-timeout:
			slog.Warn("advisor: session completion timeout", "session_id", sessionID)
			return
		}
	}
}

// ListConversations returns recent conversations for a user.
func (a *AdvisorEngine) ListConversations(userID uuid.UUID, limit int) ([]models.AdvisorConversation, error) {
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
	var conv models.AdvisorConversation
	if err := a.db.First(&conv, "id = ? AND user_id = ?", convID, userID).Error; err != nil {
		return nil, nil, fmt.Errorf("conversation not found")
	}

	// Unified-first: ownership already verified above via AdvisorConversation; the
	// unified Conversation shares the same id (1:1 identity, advisor.go:Chat).
	if store := a.engine.ConversationStore(); store != nil {
		if msgs, err := store.LoadDisplayMessages(convID); err == nil && len(msgs) > 0 {
			return &conv, msgs, nil
		} else if err != nil {
			slog.Warn("advisor: unified history read failed, falling back to legacy table",
				"conversation_id", convID.String(), "error", err)
		}
	}

	// Fallback: legacy advisor_messages (not-yet-backfilled history).
	var msgs []models.AdvisorMessage
	err := a.db.Where("conversation_id = ?", convID).
		Order("created_at ASC").
		Find(&msgs).Error
	return &conv, msgs, err
}

// DeleteConversation deletes a conversation and its messages.
func (a *AdvisorEngine) DeleteConversation(userID, convID uuid.UUID) error {
	result := a.db.Where("id = ? AND user_id = ?", convID, userID).Delete(&models.AdvisorConversation{})
	if result.RowsAffected == 0 {
		return fmt.Errorf("conversation not found")
	}
	return result.Error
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
