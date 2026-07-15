package drawchat

import (
	"encoding/json"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

// drawSurface is the conversations.surface value the unified loop writes for
// every draw-agent turn (engine.RunDrawChat sets options["surface"]="draw").
const drawSurface = "draw"

const (
	defaultConversationLimit = 20
	maxConversationLimit     = 100
)

// ConversationsHandler serves the draw-surface conversation read path:
// list / replay / delete。写路径不变（POST /draw-agent/chat 由统一 loop 落库）；
// 这里补上 Cody 早已有、draw 一直缺的读端点——handler.go 顶部注释预言的升级，
// 也是「刷新/切文件后会话可恢复」的后端地基（方案 C 第一波）。
// task 202607112308-draw-conversation-read-api。
type ConversationsHandler struct {
	store *agent.ConversationStore
}

// NewConversationsHandler wraps the unified conversation store.
func NewConversationsHandler(store *agent.ConversationStore) *ConversationsHandler {
	return &ConversationsHandler{store: store}
}

// RegisterRoutes installs the read endpoints under /draw-agent, mirroring
// cody.Handler.RegisterRoutes.
func (h *ConversationsHandler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	g := rg.Group("/draw-agent", authMiddleware)
	g.GET("/conversations", h.List)
	g.GET("/conversations/:id", h.Get)
	g.DELETE("/conversations/:id", h.Delete)
}

// List returns the current user's draw conversations, optionally filtered to
// one diagram (query diagram_set_id), most-recently-active first.
func (h *ConversationsHandler) List(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	var entityID *uuid.UUID
	if raw := c.Query("diagram_set_id"); raw != "" {
		id, err := uuid.Parse(raw)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid diagram_set_id"})
			return
		}
		entityID = &id
	}

	limit := defaultConversationLimit
	if raw := c.Query("limit"); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n <= 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid limit"})
			return
		}
		limit = min(n, maxConversationLimit)
	}

	convs, err := h.store.ListConversationsBySurfaceEntity(drawSurface, userID, entityID, limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"conversations": convs})
}

// conversationMessageDTO is the replay projection of one unified message row.
// Content 直接透传存储层的 []agent.ContentBlock JSON（text / tool_use /
// tool_result），投影折叠（tool_* → 「已更新画布」标记等）由前端做——与
// LoadMessageRows 的 surface-neutral 约定一致。
type conversationMessageDTO struct {
	ID          uuid.UUID       `json:"id"`
	ParentID    *uuid.UUID      `json:"parent_id,omitempty"`
	Role        string          `json:"role"`
	Content     json.RawMessage `json:"content"`
	IsSidechain bool            `json:"is_sidechain,omitempty"`
	AgentID     string          `json:"agent_id,omitempty"`
	CreatedAt   time.Time       `json:"created_at"`
}

// Get returns one owned draw conversation head plus its full message rows
// (leaf→root walk, oldest first) for history replay. Non-owned / non-existent /
// non-draw conversations all yield 404 (owner-scoped semantics, same as Cody).
func (h *ConversationsHandler) Get(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	convID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid conversation id"})
		return
	}

	conv, err := h.store.GetOwnedConversation(convID, userID)
	if err != nil || conv.Surface != drawSurface {
		c.JSON(http.StatusNotFound, gin.H{"error": "conversation not found"})
		return
	}

	rows, err := h.store.LoadMessageRows(convID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	msgs := make([]conversationMessageDTO, 0, len(rows))
	resolvedReferences := []paradigmreference.ResolvedReference{}
	for i := range rows {
		row := rows[i]
		if row.Role == string(agent.RoleUser) {
			// Top-level metadata describes the latest user turn. A later turn that
			// carries no references intentionally clears an older turn's snapshot.
			resolvedReferences = []paradigmreference.ResolvedReference{}
		}
		content := json.RawMessage(row.Content)
		if !json.Valid(content) {
			// 防御：存量脏行不至于毁掉整个回放响应。
			quoted, _ := json.Marshal(row.Content)
			content = quoted
		} else if row.Role == string(agent.RoleUser) {
			var blocks []agent.ContentBlock
			if err := json.Unmarshal(content, &blocks); err == nil {
				markerFound := false
				for j := range blocks {
					if blocks[j].Type != "text" {
						continue
					}
					clean, references, found := stripResolvedReferenceMarker(blocks[j].Text)
					if !found {
						continue
					}
					blocks[j].Text = clean
					resolvedReferences = references
					markerFound = true
				}
				if markerFound {
					if encoded, err := json.Marshal(blocks); err == nil {
						content = encoded
					}
				}
			}
		}
		msgs = append(msgs, conversationMessageDTO{
			ID:          row.ID,
			ParentID:    row.ParentID,
			Role:        row.Role,
			Content:     content,
			IsSidechain: row.IsSidechain,
			AgentID:     row.AgentID,
			CreatedAt:   row.CreatedAt,
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"conversation":        conv,
		"messages":            msgs,
		"resolved_references": resolvedReferences,
	})
}

// Delete removes an owned draw conversation; message rows cascade via FK.
func (h *ConversationsHandler) Delete(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	convID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid conversation id"})
		return
	}

	// 先按 owner+surface 取头行：非 draw 面的会话对本端点视同不存在，
	// 防止经 draw 端点误删 Cody/QA 等其它 surface 的会话。
	conv, err := h.store.GetOwnedConversation(convID, userID)
	if err != nil || conv.Surface != drawSurface {
		c.JSON(http.StatusNotFound, gin.H{"error": "conversation not found"})
		return
	}

	affected, err := h.store.DeleteOwnedConversation(convID, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if affected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "conversation not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "deleted"})
}
