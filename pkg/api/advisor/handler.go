// Package advisor provides HTTP handlers for the top-level advisor agent API.
package advisor

import (
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles advisor-related HTTP requests.
type Handler struct {
	advisor *agent.AdvisorEngine
}

// NewHandler creates a new advisor handler.
func NewHandler(advisor *agent.AdvisorEngine) *Handler {
	return &Handler{advisor: advisor}
}

// RegisterRoutes registers advisor routes on the given router group.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	advisor := rg.Group("/advisor", authMiddleware)
	advisor.POST("/chat", h.Chat)
	advisor.GET("/conversations", h.ListConversations)
	advisor.GET("/conversations/:id", h.GetConversation)
	advisor.DELETE("/conversations/:id", h.DeleteConversation)
	advisor.GET("/stream/:session_id", h.StreamSession)
	advisor.POST("/conversations/:id/cancel/:session_id", h.CancelSession)
}

// RegisterPublicRoutes registers unauthenticated public advisor routes.
func (h *Handler) RegisterPublicRoutes(rg *gin.RouterGroup, rateLimit gin.HandlerFunc) {
	pub := rg.Group("/advisor/public", rateLimit)
	pub.POST("/chat", h.PublicChat)
	pub.GET("/stream/:session_id", h.StreamSession)
}

// chatRequest carries a Cody message plus the shared Composer payload
// (ADR 0015 §三-bis / 03-design §A.2，切片 3). references[]/command are additive,
// optional, and向后兼容 —— 老客户端不带这两个字段时行为不变。
type chatRequest struct {
	Message        string                   `json:"message" binding:"required"`
	ConversationID *string                  `json:"conversation_id,omitempty"`
	PageContext    string                   `json:"page_context,omitempty"`
	References     []agent.Reference        `json:"references,omitempty"`
	Command        *agent.CommandInvocation `json:"command,omitempty"`
}

type publicChatRequest struct {
	Message     string                   `json:"message" binding:"required"`
	PageContext string                   `json:"page_context,omitempty"`
	References  []agent.Reference        `json:"references,omitempty"`
	Command     *agent.CommandInvocation `json:"command,omitempty"`
}

// Chat sends a message to the advisor and starts an agent session.
func (h *Handler) Chat(c *gin.Context) {
	var req chatRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID, _ := middleware.GetUserID(c)

	var convID *uuid.UUID
	if req.ConversationID != nil && *req.ConversationID != "" {
		id, err := uuid.Parse(*req.ConversationID)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid conversation_id"})
			return
		}
		convID = &id
	}

	sessionID, conversationID, err := h.advisor.Chat(c.Request.Context(), userID, convID, req.Message, req.PageContext, req.References, req.Command)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusAccepted, gin.H{
		"session_id":      sessionID,
		"conversation_id": conversationID,
		"status":          "pending",
	})
}

// PublicChat sends a message to the public advisor.
func (h *Handler) PublicChat(c *gin.Context) {
	var req publicChatRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	sessionID, err := h.advisor.PublicChat(c.Request.Context(), req.Message, req.PageContext, req.References, req.Command)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusAccepted, gin.H{"session_id": sessionID})
}

// ListConversations returns recent conversations for the current user.
func (h *Handler) ListConversations(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	convs, err := h.advisor.ListConversations(userID, 50)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"conversations": convs})
}

// GetConversation returns a conversation with all its messages.
func (h *Handler) GetConversation(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	convID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid conversation id"})
		return
	}

	conv, msgs, err := h.advisor.GetConversation(userID, convID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"conversation": conv,
		"messages":     msgs,
	})
}

// DeleteConversation deletes a conversation.
func (h *Handler) DeleteConversation(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	convID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid conversation id"})
		return
	}

	if err := h.advisor.DeleteConversation(userID, convID); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "deleted"})
}

// StreamSession provides SSE streaming for an advisor session.
func (h *Handler) StreamSession(c *gin.Context) {
	sessionID, err := uuid.Parse(c.Param("session_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid session id"})
		return
	}

	// Check session exists
	engine := h.advisor.Engine()
	session, err := engine.GetSession(sessionID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "session not found"})
		return
	}

	// SSE headers
	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	// If already terminal, send final state
	if session.Status == "success" || session.Status == "failed" || session.Status == "cancelled" {
		writeSSE(c, "session_done", agent.SessionDoneData{
			Status:   session.Status,
			Result:   session.Result,
			ErrorMsg: session.ErrorMsg,
		})
		return
	}

	// Subscribe to live events
	ch := h.advisor.SubscribeSession(sessionID)
	defer h.advisor.UnsubscribeSession(sessionID, ch)

	ctx := c.Request.Context()
	for {
		select {
		case <-ctx.Done():
			return
		case event, ok := <-ch:
			if !ok {
				return
			}
			writeSSE(c, event.Type, event.Data)
			if event.Type == "session_done" || event.Type == "error" {
				return
			}
		}
	}
}

// CancelSession cancels a running advisor session.
func (h *Handler) CancelSession(c *gin.Context) {
	sessionID, err := uuid.Parse(c.Param("session_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid session id"})
		return
	}

	engine := h.advisor.Engine()
	if err := engine.CancelSession(sessionID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "cancelled"})
}

func writeSSE(c *gin.Context, eventType string, data any) {
	jsonData, err := json.Marshal(data)
	if err != nil {
		return
	}
	c.Writer.Write([]byte(fmt.Sprintf("event: %s\ndata: %s\n\n", eventType, string(jsonData))))
	c.Writer.Flush()
}
