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
// Conversation shares the supplied thread id 1:1 (e.g. Conversation.ID for
// Cody). Find by id; if absent, create WITH that id (+ surface/entity/user). This
// preserves per-thread isolation — distinct threads → distinct rows — whereas the
// scope-keyed GetOrCreateConversation would collapse every same-{surface,entity}
// thread of a user into one (wrong for Cody/Ask, which have many threads per scope).
// This is the path the loop uses (ADR 0016 §五 / task 03 §C2).
func (s *ConversationStore) GetOrCreateConversationByID(convID uuid.UUID, surface string, entityID *uuid.UUID, userID uuid.UUID) (*models.Conversation, error) {
	var conv models.Conversation
	err := s.db.First(&conv, "id = ?", convID).Error
	if err == nil {
		// —— 会话 IDOR 修复（task 202607120521 / 评审 R5）。
		//
		// 修复前：这里命中就直接 `return &conv, nil`——**收了 userID 参数却从不比对**。
		// 于是拿到他人 conversation 的 UUID，就能把别人的对话史读进自己的 LLM 上下文、
		// 向其追加消息、改标题。与已亲验的 profile IDOR（R1）结构同构。
		//
		// surface 也必须校验：否则同一用户的 draw 面会话可被 Cody 面冒领，串了产品边界
		// 与工具权限（不同 surface 的 SKILL.md 白名单不同）。
		//
		// 不匹配时**不报错、不泄露「该 UUID 存在」**，而是降级为新建一轮独立会话——
		// 攻击者拿到的是一个空会话，与「这个 id 不存在」完全无法区分。
		if conv.UserID == userID && conv.Surface == surface {
			return &conv, nil
		}
		return s.createConversation(uuid.New(), surface, entityID, userID)
	}
	if err != gorm.ErrRecordNotFound {
		return nil, err
	}
	return s.createConversation(convID, surface, entityID, userID)
}

func (s *ConversationStore) createConversation(convID uuid.UUID, surface string, entityID *uuid.UUID, userID uuid.UUID) (*models.Conversation, error) {
	conv := models.Conversation{ID: convID, UserID: userID, Surface: surface, EntityID: entityID}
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

// ListConversationsBySurfaceEntity is ListConversationsBySurface with an
// optional entity filter: when entityID is non-nil only conversations pinned to
// that surface entity are returned（draw 面 = 一张图的全部会话线程）。Draw 读端点
// 专用，不改既有函数签名（Cody 调用方零影响）。
// task 202607112308-draw-conversation-read-api。
func (s *ConversationStore) ListConversationsBySurfaceEntity(surface string, userID uuid.UUID, entityID *uuid.UUID, limit int) ([]models.Conversation, error) {
	q := s.db.Where("surface = ? AND user_id = ?", surface, userID)
	if entityID != nil {
		q = q.Where("entity_id = ?", *entityID)
	}
	var convs []models.Conversation
	err := q.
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
// marshaled to JSON for storage, preserving tool_use↔tool_result pairing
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

// isAllToolResult reports whether every block is a tool_result (and there is at
// least one). Such a message is a tool_result carrier — persisted under role=user
// but must replay as RoleTool to preserve tool_use↔tool_result pairing for the
// OpenAI-compatible provider.
func isAllToolResult(blocks []ContentBlock) bool {
	if len(blocks) == 0 {
		return false
	}
	for i := range blocks {
		b := blocks[i]
		if b.Type != "tool_result" {
			return false
		}
	}
	return true
}

// LoadMessageRows walks the message tree from the conversation's current leaf
// back to the root and returns raw unified Message rows in chronological
// (oldest → newest) order. It is intentionally surface-neutral: Cody / Draw / QA
// display adapters decide how to project these rows for their UI.
func (s *ConversationStore) LoadMessageRows(conversationID uuid.UUID) ([]models.Message, error) {
	var conv models.Conversation
	if err := s.db.First(&conv, "id = ?", conversationID).Error; err != nil {
		return nil, err
	}
	if conv.LeafID == nil {
		return []models.Message{}, nil
	}

	// Walk leaf→root, collecting rows newest-first, then reverse.
	var reversed []models.Message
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

		reversed = append(reversed, row)
	}

	out := make([]models.Message, len(reversed))
	for i := range reversed {
		out[len(reversed)-1-i] = reversed[i]
	}
	return out, nil
}

// LoadHistory walks the message tree from the conversation's current leaf back
// along ParentID to the root, returning the chain in chronological (oldest →
// newest) order. Each stored message is unmarshalled back into a []ContentBlock,
// keeping the full trajectory (text / tool_use / tool_result) intact.
//
// Returns an empty slice (not an error) for a conversation with no messages.
func (s *ConversationStore) LoadHistory(conversationID uuid.UUID) ([]Message, error) {
	rows, err := s.LoadMessageRows(conversationID)
	if err != nil {
		return nil, err
	}
	history := make([]Message, 0, len(rows))
	for i := range rows {
		row := rows[i]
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
		history = append(history, Message{
			Role:    role,
			Content: blocks,
		})
	}
	return history, nil
}
