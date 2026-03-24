// Package agent provides HTTP handlers for the agent analysis API.
package agent

import (
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles agent-related HTTP requests.
type Handler struct {
	engine *agent.Engine
}

// NewHandler creates a new agent handler.
func NewHandler(engine *agent.Engine) *Handler {
	return &Handler{engine: engine}
}

// RegisterRoutes registers agent routes on the given router group.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	// Project-scoped endpoints
	projects := rg.Group("/projects/:id/agent", authMiddleware)
	projects.POST("/analyze", h.Analyze)
	projects.POST("/ask", h.Ask)
	projects.POST("/run", h.RunCard) // Unified card deck endpoint

	// Session endpoints
	sessions := rg.Group("/agent/sessions", authMiddleware)
	sessions.GET("/:session_id", h.GetSession)
	sessions.GET("/:session_id/steps", h.GetSteps)
	sessions.GET("/:session_id/stream", h.StreamSession)
	sessions.POST("/:session_id/cancel", h.CancelSession)

	// Project-scoped session list
	projects.GET("/sessions", h.ListSessions)

	// Card decks and strategies
	rg.GET("/agent/strategies", authMiddleware, h.ListStrategies)
	rg.GET("/agent/card-decks", authMiddleware, h.ListCardDecks)
	rg.GET("/agent/card-decks/:slug", authMiddleware, h.GetCardDeck)
}

type analyzeRequest struct {
	Strategy string            `json:"strategy" binding:"required"`
	Options  map[string]string `json:"options,omitempty"`
}

// Analyze triggers a strategy-based analysis.
func (h *Handler) Analyze(c *gin.Context) {
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid project id"})
		return
	}

	var req analyzeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID, _ := middleware.GetUserID(c)

	sessionID, err := h.engine.RunAnalyze(c.Request.Context(), projectID, userID, req.Strategy, req.Options)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusAccepted, gin.H{
		"session_id": sessionID,
		"status":     "pending",
	})
}

type askRequest struct {
	Query   string            `json:"query" binding:"required"`
	Options map[string]string `json:"options,omitempty"`
}

// Ask handles a free-form question.
func (h *Handler) Ask(c *gin.Context) {
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid project id"})
		return
	}

	var req askRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID, _ := middleware.GetUserID(c)

	sessionID, err := h.engine.RunAsk(c.Request.Context(), projectID, userID, req.Query, req.Options)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusAccepted, gin.H{
		"session_id": sessionID,
		"status":     "pending",
	})
}

// GetSession returns the status and result of a session.
func (h *Handler) GetSession(c *gin.Context) {
	sessionID, err := uuid.Parse(c.Param("session_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid session id"})
		return
	}

	result, err := h.engine.GetSession(sessionID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "session not found"})
		return
	}

	c.JSON(http.StatusOK, result)
}

// GetSteps returns all execution steps of a session.
func (h *Handler) GetSteps(c *gin.Context) {
	sessionID, err := uuid.Parse(c.Param("session_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid session id"})
		return
	}

	steps, err := h.engine.GetSteps(sessionID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"steps": steps})
}

// CancelSession cancels a running or pending session.
func (h *Handler) CancelSession(c *gin.Context) {
	sessionID, err := uuid.Parse(c.Param("session_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid session id"})
		return
	}

	if err := h.engine.CancelSession(sessionID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"status": "cancelled"})
}

// StreamSession streams real-time events for a session via SSE.
func (h *Handler) StreamSession(c *gin.Context) {
	sessionID, err := uuid.Parse(c.Param("session_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid session id"})
		return
	}

	// Check if session exists and if it's already terminal
	session, err := h.engine.GetSession(sessionID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "session not found"})
		return
	}

	// Set SSE headers
	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	// If session is already terminal, send final state and close
	if session.Status == "success" || session.Status == "failed" || session.Status == "cancelled" {
		writeSSE(c, "session_done", agent.SessionDoneData{
			Status:   session.Status,
			Result:   session.Result,
			ErrorMsg: session.ErrorMsg,
		})
		return
	}

	// Subscribe to live events
	ch := h.engine.SubscribeSession(sessionID)
	defer h.engine.UnsubscribeSession(sessionID, ch)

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

// ListSessions returns recent sessions for a project.
func (h *Handler) ListSessions(c *gin.Context) {
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid project id"})
		return
	}

	sessions, err := h.engine.ListSessions(projectID, 20)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"sessions": sessions})
}

// runCardRequest is the unified request body for running a card deck.
type runCardRequest struct {
	CardDeck       string            `json:"card_deck" binding:"required"`
	Goal           string            `json:"goal,omitempty"`
	SourceJobID    string            `json:"source_job_id,omitempty"`
	OutputLanguage string            `json:"output_language,omitempty"`
	Options        map[string]string `json:"options,omitempty"`
	ParentArtifactID string          `json:"parent_artifact_id,omitempty"`
}

// RunCard runs a card deck session (unified endpoint for both analysis and generation).
func (h *Handler) RunCard(c *gin.Context) {
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid project id"})
		return
	}

	var req runCardRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID, _ := middleware.GetUserID(c)

	deck, err := h.engine.GetCardDeck(req.CardDeck)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": fmt.Sprintf("card deck not found: %s", req.CardDeck)})
		return
	}

	// Build input JSON from request
	inputMap := map[string]any{
		"card_deck": req.CardDeck,
	}
	if req.Goal != "" {
		inputMap["goal"] = req.Goal
	}
	if req.SourceJobID != "" {
		inputMap["source_job_id"] = req.SourceJobID
	}
	if req.OutputLanguage != "" {
		inputMap["output_language"] = req.OutputLanguage
	}
	if req.ParentArtifactID != "" {
		inputMap["parent_artifact_id"] = req.ParentArtifactID
	}
	if req.Options != nil {
		inputMap["options"] = req.Options
	}
	inputJSON, _ := json.Marshal(inputMap)

	sessionID, err := h.engine.RunCard(c.Request.Context(), projectID, userID, deck, string(inputJSON), req.Options)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusAccepted, gin.H{
		"session_id": sessionID,
		"status":     "pending",
		"card_deck":  req.CardDeck,
	})
}

// ListCardDecks returns all available card decks.
func (h *Handler) ListCardDecks(c *gin.Context) {
	decks, err := h.engine.ListCardDecks()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"card_decks": decks})
}

// GetCardDeck returns a single card deck by slug.
func (h *Handler) GetCardDeck(c *gin.Context) {
	slug := c.Param("slug")
	deck, err := h.engine.GetCardDeck(slug)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": fmt.Sprintf("card deck not found: %s", slug)})
		return
	}
	c.JSON(http.StatusOK, deck)
}

// ListStrategies returns available analysis strategies.
func (h *Handler) ListStrategies(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"strategies": agent.ListStrategies(),
	})
}

func writeSSE(c *gin.Context, event string, data any) {
	jsonData, err := json.Marshal(data)
	if err != nil {
		return
	}
	fmt.Fprintf(c.Writer, "event: %s\ndata: %s\n\n", event, jsonData)
	c.Writer.Flush()
}
