package agent

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ConversationStore manages unified, all-surface conversation persistence for
// the unified Agent Harness (ADR 0016 §一/二/五). It is the single session
// source of truth — full-fidelity message trees keyed by {surface, entity, user}
// scope. It follows the same shape as SessionStore: a *gorm.DB injected at
// construction, returning the gorm error verbatim to callers.
type ConversationStore struct {
	db *gorm.DB
}

// NewConversationStore creates a new conversation store.
func NewConversationStore(db *gorm.DB) *ConversationStore {
	return &ConversationStore{db: db}
}

// DB exposes the underlying *gorm.DB. May be nil when constructed without one.
func (s *ConversationStore) DB() *gorm.DB {
	return s.db
}

// GetOrCreateConversation returns the conversation for the given scope
// {surface, entityID, userID}, creating it if none exists. The scope axes mirror
// ADR 0016 §五: surface ("global" for Cody, "draw", "ask", …) + optional entity
// (e.g. a diagram) + user. When entityID is nil the conversation is scoped to
// the surface+user pair only (Cody global surface has no entity).
func (s *ConversationStore) GetOrCreateConversation(surface string, entityID *uuid.UUID, userID uuid.UUID) (*models.Conversation, error) {
	query := s.db.Where("surface = ? AND user_id = ?", surface, userID)
	if entityID != nil {
		query = query.Where("entity_id = ?", *entityID)
	} else {
		query = query.Where("entity_id IS NULL")
	}

	var conv models.Conversation
	err := query.First(&conv).Error
	if err == nil {
		return &conv, nil
	}
	if err != gorm.ErrRecordNotFound {
		return nil, err
	}

	conv = models.Conversation{
		UserID:   userID,
		Surface:  surface,
		EntityID: entityID,
	}
	if err := s.db.Create(&conv).Error; err != nil {
		return nil, err
	}
	return &conv, nil
}

// GetOrCreateConversationByID is the IDENTITY-keyed get-or-create: the unified
// Conversation shares the supplied thread id 1:1 (e.g. AdvisorConversation.ID for
// Cody). Find by id; if absent, create WITH that id (+ surface/entity/user). This
// preserves per-thread isolation — distinct threads → distinct rows — whereas the
// scope-keyed GetOrCreateConversation would collapse every same-{surface,entity}
// thread of a user into one (wrong for Cody/Ask, which have many threads per scope).
// This is the path the loop uses (ADR 0016 §五 / task 03 §C2).
func (s *ConversationStore) GetOrCreateConversationByID(convID uuid.UUID, surface string, entityID *uuid.UUID, userID uuid.UUID) (*models.Conversation, error) {
	var conv models.Conversation
	err := s.db.First(&conv, "id = ?", convID).Error
	if err == nil {
		return &conv, nil
	}
	if err != gorm.ErrRecordNotFound {
		return nil, err
	}
	conv = models.Conversation{ID: convID, UserID: userID, Surface: surface, EntityID: entityID}
	if err := s.db.Create(&conv).Error; err != nil {
		return nil, err
	}
	return &conv, nil
}

// UpsertConversationHead ensures the unified Conversation head for a thread exists
// (creating it via GetOrCreateConversationByID) and maintains its display metadata:
// it bumps last_message_at to now, and sets Title only when the row's title is still
// empty (never clobbers an existing title). This lets a surface (e.g. Cody) own the
// conversation HEAD in the unified store — title + recency for the conversation list —
// rather than the legacy advisor_conversations table (ADR 0016 头行迁移, task step 7).
//
// The loop's GetOrCreateConversationByID creates head rows WITHOUT a title (it only
// knows the thread id); calling this from the surface entry-point backfills the title
// from the first user message before the list ever reads it.
func (s *ConversationStore) UpsertConversationHead(convID uuid.UUID, surface string, entityID *uuid.UUID, userID uuid.UUID, title string) error {
	conv, err := s.GetOrCreateConversationByID(convID, surface, entityID, userID)
	if err != nil {
		return err
	}
	now := time.Now().UTC()
	updates := map[string]any{"last_message_at": &now}
	if conv.Title == "" && title != "" {
		updates["title"] = title
	}
	return s.db.Model(&models.Conversation{}).Where("id = ?", convID).Updates(updates).Error
}

// GetOwnedConversation returns the conversation head only when it belongs to userID
// (owner-scoped 404 semantics for the surface read path). ADR 0016 头行迁移 step 7.
func (s *ConversationStore) GetOwnedConversation(convID, userID uuid.UUID) (*models.Conversation, error) {
	var c models.Conversation
	if err := s.db.First(&c, "id = ? AND user_id = ?", convID, userID).Error; err != nil {
		return nil, err
	}
	return &c, nil
}

// DeleteOwnedConversation deletes a user's conversation head; its Message rows cascade
// via the FK OnDelete:CASCADE. Returns rows affected (0 = not found / not owned).
func (s *ConversationStore) DeleteOwnedConversation(convID, userID uuid.UUID) (int64, error) {
	res := s.db.Where("id = ? AND user_id = ?", convID, userID).Delete(&models.Conversation{})
	return res.RowsAffected, res.Error
}

// ListConversationsBySurface returns a user's conversation heads for a surface,
// most-recently-active first (COALESCE(last_message_at, created_at) DESC), capped at
// limit. This is the unified-store source for surface conversation lists (e.g. Cody),
// replacing the per-surface legacy head table (ADR 0016 头行迁移, task step 7).
func (s *ConversationStore) ListConversationsBySurface(surface string, userID uuid.UUID, limit int) ([]models.Conversation, error) {
	var convs []models.Conversation
	err := s.db.
		Where("surface = ? AND user_id = ?", surface, userID).
		Order("COALESCE(last_message_at, created_at) DESC").
		Limit(limit).
		Find(&convs).Error
	return convs, err
}

// AppendMessage appends a full-fidelity message to a conversation and advances
// the tip. The new message's ParentID defaults to the conversation's current
// LeafID (the tree tip); pass an explicit parentID to fork. After insert it
// updates the conversation's LeafID to the new message and bumps LastMessageAt.
//
// content is the structured []ContentBlock (text / tool_use / tool_result) —
// marshalled to JSON for storage, preserving tool_use↔tool_result pairing
// (ADR 0016 §二).
func (s *ConversationStore) AppendMessage(
	conversationID uuid.UUID,
	role Role,
	content []ContentBlock,
	parentID *uuid.UUID,
	isSidechain bool,
	agentID string,
) (*models.Message, error) {
	var conv models.Conversation
	if err := s.db.First(&conv, "id = ?", conversationID).Error; err != nil {
		return nil, err
	}

	// ParentID defaults to the current leaf (tip of the tree).
	if parentID == nil {
		parentID = conv.LeafID
	}

	raw, err := json.Marshal(content)
	if err != nil {
		return nil, err
	}

	msg := models.Message{
		ConversationID: conversationID,
		ParentID:       parentID,
		Role:           string(role),
		Content:        string(raw),
		IsSidechain:    isSidechain,
		AgentID:        agentID,
	}
	if err := s.db.Create(&msg).Error; err != nil {
		return nil, err
	}

	// Advance the tip + last-activity timestamp.
	now := time.Now().UTC()
	if err := s.db.Model(&models.Conversation{}).
		Where("id = ?", conversationID).
		Updates(map[string]any{
			"leaf_id":         msg.ID,
			"last_message_at": &now,
		}).Error; err != nil {
		return nil, err
	}

	return &msg, nil
}

// LoadHistory walks the message tree from the conversation's current leaf back
// along ParentID to the root, returning the chain in chronological (oldest →
// newest) order. Each stored message is unmarshalled back into a []ContentBlock,
// keeping the full trajectory (text / tool_use / tool_result) intact.
//
// Returns an empty slice (not an error) for a conversation with no messages.
// isAllToolResult reports whether every block is a tool_result (and there is at
// least one). Such a message is a tool_result carrier — persisted under role=user
// but must replay as RoleTool to preserve tool_use↔tool_result pairing for the
// OpenAI-compatible provider.
func isAllToolResult(blocks []ContentBlock) bool {
	if len(blocks) == 0 {
		return false
	}
	for _, b := range blocks {
		if b.Type != "tool_result" {
			return false
		}
	}
	return true
}

// LoadDisplayMessages walks the same leaf→root tree as LoadHistory and flattens
// each unified Message into a display-shaped models.AdvisorMessage, preserving the
// exact JSON the advisor history API has always returned ({id, conversation_id,
// role, content, metadata, created_at}). This is the unified-store read path for
// Cody history (ADR 0016 §一/二; task step 6a).
//
// Flattening rules — exact display parity with BOTH the legacy advisor_messages
// table AND the live stream, each of which commits exactly ONE assistant bubble per
// turn (the final answer = session.Result):
//   - role=tool messages (tool_result carriers) are skipped — never shown as bubbles.
//   - assistant messages whose text is empty (pure tool_use turns) are skipped.
//   - content = ExtractText(blocks): the text blocks only.
//   - CONSECUTIVE assistant bubbles (a turn's intermediate "let me check…" narration
//     followed by the final answer) collapse to the LAST one — matching the live
//     UI, which only commits data.result (the final assistant turn) per session_done.
//     Without this, reloaded history would show extra intermediate bubbles the user
//     never saw committed live (a parity regression, not a content loss).
//
// Returns an empty slice (not an error) for a conversation with no messages, so the
// caller can fall back to the legacy table for not-yet-backfilled history.
func (s *ConversationStore) LoadDisplayMessages(conversationID uuid.UUID) ([]models.AdvisorMessage, error) {
	var conv models.Conversation
	if err := s.db.First(&conv, "id = ?", conversationID).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return []models.AdvisorMessage{}, nil
		}
		return nil, err
	}
	if conv.LeafID == nil {
		return []models.AdvisorMessage{}, nil
	}

	// Walk leaf→root, collecting display rows newest-first, then reverse.
	var reversed []models.AdvisorMessage
	cursor := conv.LeafID
	for cursor != nil {
		var row models.Message
		if err := s.db.First(&row, "id = ?", *cursor).Error; err != nil {
			if err == gorm.ErrRecordNotFound {
				break
			}
			return nil, err
		}
		cursor = row.ParentID

		// Skip tool_result carriers (stored under role=user) and tool messages —
		// they were never shown as bubbles in the legacy table.
		if Role(row.Role) == RoleTool {
			continue
		}
		var blocks []ContentBlock
		if len(row.Content) > 0 {
			if err := json.Unmarshal([]byte(row.Content), &blocks); err != nil {
				return nil, err
			}
		}
		if isAllToolResult(blocks) {
			continue
		}
		text := ExtractText(blocks)
		if text == "" {
			// Pure tool_use assistant turn (no prose) — not a display bubble.
			continue
		}
		metadata := "{}"
		if Role(row.Role) == RoleUser {
			text, metadata = displayTextAndMetadataFromComposedQuery(text)
		}
		// Collapse a turn's assistant bubbles to the final (newest) one. We walk
		// newest→root, so the FIRST assistant of a consecutive run is the final
		// answer; older intermediate-narration assistants in the same run (no user
		// message between them) are dropped to match the live UI's one-bubble-per-turn
		// commit. User bubbles are always kept (they break the run).
		if Role(row.Role) == RoleAssistant && len(reversed) > 0 &&
			Role(reversed[len(reversed)-1].Role) == RoleAssistant {
			continue
		}
		reversed = append(reversed, models.AdvisorMessage{
			ID:             row.ID,
			ConversationID: row.ConversationID,
			Role:           row.Role,
			Content:        text,
			Metadata:       metadata,
			CreatedAt:      row.CreatedAt,
		})
	}

	out := make([]models.AdvisorMessage, len(reversed))
	for i, m := range reversed {
		out[len(reversed)-1-i] = m
	}
	return out, nil
}

func (s *ConversationStore) LoadHistory(conversationID uuid.UUID) ([]Message, error) {
	var conv models.Conversation
	if err := s.db.First(&conv, "id = ?", conversationID).Error; err != nil {
		return nil, err
	}
	if conv.LeafID == nil {
		return []Message{}, nil
	}

	// Walk from leaf to root following ParentID. Build the chain newest-first,
	// then reverse to chronological order.
	var reversed []Message
	cursor := conv.LeafID
	for cursor != nil {
		var row models.Message
		if err := s.db.First(&row, "id = ?", *cursor).Error; err != nil {
			if err == gorm.ErrRecordNotFound {
				break
			}
			return nil, err
		}

		var blocks []ContentBlock
		if len(row.Content) > 0 {
			if err := json.Unmarshal([]byte(row.Content), &blocks); err != nil {
				return nil, err
			}
		}
		// Reverse the persist-side role mapping: tool_result carriers are stored
		// under role="user" (Anthropic shape), but the live loop + provider expect
		// RoleTool so the OpenAI-compatible converter emits a "tool" message after
		// the assistant's tool_calls. Without this, replayed tool_results ride a
		// user message → DeepSeek 400 "assistant message with tool_calls must be
		// followed by tool messages". Restore RoleTool when every block is a
		// tool_result (ADR 0016 §二 tool_use↔tool_result pairing integrity).
		role := Role(row.Role)
		if role == RoleUser && isAllToolResult(blocks) {
			role = RoleTool
		}
		reversed = append(reversed, Message{
			Role:    role,
			Content: blocks,
		})
		cursor = row.ParentID
	}

	// Reverse into chronological (oldest → newest) order.
	history := make([]Message, len(reversed))
	for i, m := range reversed {
		history[len(reversed)-1-i] = m
	}
	return history, nil
}
