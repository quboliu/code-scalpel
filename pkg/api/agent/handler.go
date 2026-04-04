// Package agent provides HTTP handlers for the agent analysis API.
package agent

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles agent-related HTTP requests.
type Handler struct {
	engine *agent.Engine
	genCfg config.GenerationConfig
}

// NewHandler creates a new agent handler.
func NewHandler(engine *agent.Engine, genCfg ...config.GenerationConfig) *Handler {
	h := &Handler{engine: engine}
	if len(genCfg) > 0 {
		h.genCfg = genCfg[0]
	}
	return h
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

	// Active sessions (cross-project, for Task Center)
	rg.GET("/agent/sessions/active", authMiddleware, h.ListActiveSessions)

	// Project-scoped session list
	projects.GET("/sessions", h.ListSessions)

	// Card deck CRUD
	decks := rg.Group("/agent/card-decks", authMiddleware)
	decks.GET("", h.ListCardDecks)
	decks.GET("/:slug", h.GetCardDeck)
	decks.POST("", h.CreateCardDeckHandler)
	decks.PUT("/:id", h.UpdateCardDeckHandler)
	decks.DELETE("/:id", h.DeleteCardDeckHandler)
	decks.POST("/:id/copy", h.CopyCardDeckHandler)

	// Tools listing
	rg.GET("/agent/tools", authMiddleware, h.ListToolsHandler)

	// Save session as deck
	sessions.POST("/:session_id/save-as-deck", h.SaveSessionAsDeck)

	// Save QA as deck
	rg.POST("/agent/card-decks/from-qa", authMiddleware, h.SaveQAAsDeck)

	// Memory endpoints
	memory := rg.Group("/projects/:id/agent/memory", authMiddleware)
	memory.GET("", h.ListMemories)
	memory.POST("", h.CreateMemory)
	memory.DELETE("/:memory_id", h.DeleteMemory)
	rg.GET("/agent/memory/search", authMiddleware, h.SearchMemories)

	// Workbench endpoints
	rg.GET("/agent/config", authMiddleware, h.GetConfigHandler)
	rg.PUT("/agent/flags", authMiddleware, h.UpdateFlagHandler)
	rg.GET("/agent/memory", authMiddleware, h.ListAllMemoriesHandler)
	rg.GET("/agent/strategies/:name", authMiddleware, h.GetStrategyHandler)

	// Multi-LLM provider endpoints
	rg.GET("/agent/providers", authMiddleware, h.ListProvidersHandler)
	rg.GET("/agent/provider-bindings", authMiddleware, h.GetProviderBindingsHandler)
	rg.PUT("/agent/provider-bindings", authMiddleware, h.UpdateProviderBindingsHandler)

	// Per-Tool LLM routing
	rg.GET("/agent/tool-routes", authMiddleware, h.GetToolRoutesHandler)
	rg.PUT("/agent/tool-routes", authMiddleware, h.UpdateToolRoutesHandler)

	// Skills
	rg.GET("/agent/skills", authMiddleware, h.ListSkills)
	rg.GET("/agent/skills/:slug", authMiddleware, h.GetSkill)
	projects.POST("/skill", h.RunSkill)

	// Legacy
	rg.GET("/agent/strategies", authMiddleware, h.ListStrategies)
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

// ListActiveSessions returns all pending/running sessions for the current user.
func (h *Handler) ListActiveSessions(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	sessions, err := h.engine.ListActiveSessions(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"sessions": sessions})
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

// --- Card Deck CRUD Handlers ---

type createCardDeckRequest struct {
	Name            string                   `json:"name" binding:"required"`
	Slug            string                   `json:"slug"`
	Description     string                   `json:"description"`
	Category        string                   `json:"category"`
	ExecutionMode   string                   `json:"execution_mode"`
	AllowedTools    []string                 `json:"allowed_tools"`
	Steps           []map[string]interface{} `json:"steps"`
	SynthesisPrompt string                   `json:"synthesis_prompt"`
	OutputFormat    string                   `json:"output_format"`
	Icon            string                   `json:"icon"`
	Color           string                   `json:"color"`
}

func (h *Handler) CreateCardDeckHandler(c *gin.Context) {
	var req createCardDeckRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID, _ := middleware.GetUserID(c)

	category := req.Category
	if category == "" {
		category = "custom"
	}
	executionMode := req.ExecutionMode
	if executionMode == "" {
		executionMode = "strategy"
	}
	outputFormat := req.OutputFormat
	if outputFormat == "" {
		outputFormat = "markdown_report"
	}

	stepsJSON, _ := json.Marshal(req.Steps)
	toolsJSON, _ := json.Marshal(req.AllowedTools)

	deck := &models.CardDeck{
		Name:            req.Name,
		Slug:            req.Slug,
		Description:     req.Description,
		Category:        category,
		ExecutionMode:   executionMode,
		AllowedTools:    string(toolsJSON),
		Steps:           string(stepsJSON),
		SynthesisPrompt: req.SynthesisPrompt,
		OutputFormat:    outputFormat,
		Visibility:      "private",
		OwnerID:         &userID,
		Status:          "active",
		Icon:            req.Icon,
		Color:           req.Color,
	}

	if err := h.engine.CreateCardDeck(deck); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, deck)
}

func (h *Handler) UpdateCardDeckHandler(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid deck id"})
		return
	}

	var body map[string]any
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Convert steps and allowed_tools arrays to JSON strings for DB storage
	updates := make(map[string]any)
	for key, val := range body {
		switch key {
		case "steps", "allowed_tools":
			jsonBytes, _ := json.Marshal(val)
			updates[key] = string(jsonBytes)
		case "name", "description", "execution_mode", "synthesis_prompt", "output_format", "icon", "color", "status":
			updates[key] = val
		}
	}

	if err := h.engine.UpdateCardDeck(id, updates); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	deck, _ := h.engine.GetCardDeckByID(id)
	c.JSON(http.StatusOK, deck)
}

func (h *Handler) DeleteCardDeckHandler(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid deck id"})
		return
	}

	if err := h.engine.DeleteCardDeck(id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "archived"})
}

type copyCardDeckRequest struct {
	Name string `json:"name" binding:"required"`
	Slug string `json:"slug"`
}

func (h *Handler) CopyCardDeckHandler(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid deck id"})
		return
	}

	var req copyCardDeckRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID, _ := middleware.GetUserID(c)
	deck, err := h.engine.CopyCardDeck(id, req.Name, req.Slug, userID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, deck)
}

func (h *Handler) ListToolsHandler(c *gin.Context) {
	// Return enriched ToolMeta if available, fallback to legacy ToolInfo
	metas := h.engine.ListToolMetas()
	if len(metas) > 0 {
		c.JSON(http.StatusOK, gin.H{"tools": metas})
		return
	}
	tools := h.engine.ListTools()
	c.JSON(http.StatusOK, gin.H{"tools": tools})
}

type saveSessionAsDeckRequest struct {
	Name        string `json:"name" binding:"required"`
	Slug        string `json:"slug"`
	Description string `json:"description"`
	Icon        string `json:"icon"`
	Color       string `json:"color"`
}

func (h *Handler) SaveSessionAsDeck(c *gin.Context) {
	sessionID, err := uuid.Parse(c.Param("session_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid session id"})
		return
	}

	var req saveSessionAsDeckRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID, _ := middleware.GetUserID(c)
	deck, err := h.engine.SessionToDeck(sessionID, req.Name, req.Slug, req.Description, userID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if req.Icon != "" {
		deck.Icon = req.Icon
	}
	if req.Color != "" {
		deck.Color = req.Color
	}

	c.JSON(http.StatusCreated, deck)
}

type saveQAAsDeckRequest struct {
	Name         string   `json:"name" binding:"required"`
	Slug         string   `json:"slug"`
	Description  string   `json:"description"`
	Question     string   `json:"question" binding:"required"`
	AllowedTools []string `json:"allowed_tools"`
	Icon         string   `json:"icon"`
	Color        string   `json:"color"`
}

func (h *Handler) SaveQAAsDeck(c *gin.Context) {
	var req saveQAAsDeckRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID, _ := middleware.GetUserID(c)

	allowedTools := req.AllowedTools
	if len(allowedTools) == 0 {
		allowedTools = []string{"*"}
	}
	toolsJSON, _ := json.Marshal(allowedTools)

	deck := &models.CardDeck{
		Name:            req.Name,
		Slug:            req.Slug,
		Description:     req.Description,
		Category:        "custom",
		ExecutionMode:   "freeform",
		AllowedTools:    string(toolsJSON),
		Steps:           "[]",
		SynthesisPrompt: req.Question,
		OutputFormat:    "markdown_report",
		Visibility:      "private",
		OwnerID:         &userID,
		Status:          "active",
		Icon:            req.Icon,
		Color:           req.Color,
	}

	if err := h.engine.CreateCardDeck(deck); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, deck)
}

func writeSSE(c *gin.Context, event string, data any) {
	jsonData, err := json.Marshal(data)
	if err != nil {
		return
	}
	fmt.Fprintf(c.Writer, "event: %s\ndata: %s\n\n", event, jsonData)
	c.Writer.Flush()
}

// ListMemories returns all memory entries for a project.
func (h *Handler) ListMemories(c *gin.Context) {
	projectID := c.Param("id")
	memories, err := h.engine.ListMemories(projectID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if memories == nil {
		memories = []agent.MemoryEntry{}
	}
	c.JSON(http.StatusOK, gin.H{"memories": memories})
}

type createMemoryRequest struct {
	Type    string   `json:"type" binding:"required"`
	Title   string   `json:"title" binding:"required"`
	Content string   `json:"content" binding:"required"`
	Tags    []string `json:"tags,omitempty"`
}

// CreateMemory saves a new memory entry.
func (h *Handler) CreateMemory(c *gin.Context) {
	projectID := c.Param("id")
	var req createMemoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	now := time.Now()
	entry := agent.MemoryEntry{
		ID:        uuid.New().String(),
		Type:      agent.MemoryType(req.Type),
		Title:     req.Title,
		Content:   req.Content,
		ProjectID: projectID,
		Tags:      req.Tags,
		CreatedAt: now,
		LastUsed:  now,
	}

	if err := h.engine.CreateMemory(entry); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"memory": entry})
}

// DeleteMemory removes a memory entry.
func (h *Handler) DeleteMemory(c *gin.Context) {
	memoryID := c.Param("memory_id")
	if err := h.engine.DeleteMemory(memoryID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "deleted"})
}

// GetConfigHandler returns the current agent + LLM configuration (read-only).
func (h *Handler) GetConfigHandler(c *gin.Context) {
	agentCfg := h.engine.AgentConfig()

	// Mask API key
	maskedKey := ""
	if key := h.genCfg.DeepSeekAPIKey; len(key) > 8 {
		maskedKey = key[:4] + "****" + key[len(key)-4:]
	} else if key != "" {
		maskedKey = "****"
	}

	resp := gin.H{
		"agent": gin.H{
			"max_steps":              agentCfg.MaxSteps,
			"step_timeout":           agentCfg.StepTimeout.String(),
			"max_timeout":            agentCfg.MaxTimeout.String(),
			"token_budget":           agentCfg.TokenBudget,
			"max_parallel":           agentCfg.MaxParallel,
			"context_window_size":    agentCfg.ContextWindowSize,
			"reserved_output_tokens": agentCfg.ReservedOutputTokens,
			"memory_enabled":         agentCfg.MemoryEnabled,
			"enable_evaluation":      agentCfg.EnableEvaluation,
		},
		"generation": gin.H{
			"provider":       h.genCfg.DefaultProvider,
			"model":          h.genCfg.DefaultModel,
			"base_url":       h.genCfg.DeepSeekBaseURL,
			"api_key_masked": maskedKey,
			"max_tokens":     h.genCfg.DeepSeekMaxTokens,
			"temperature":    h.genCfg.DeepSeekTemperature,
			"timeout":        h.genCfg.DeepSeekTimeout.String(),
		},
		"feature_flags": h.engine.GetFeatureFlags(),
	}
	// Include multi-provider info if registry is available
	if reg := h.engine.ProviderRegistry(); reg != nil {
		resp["providers"] = reg.Info()
		resp["bindings"] = reg.BindingDetails()
		resp["default_provider"] = reg.Default()
	}
	resp["token_stats"] = h.engine.TokenStats()
	c.JSON(http.StatusOK, resp)
}

// ListAllMemoriesHandler returns memories across all projects.
func (h *Handler) ListAllMemoriesHandler(c *gin.Context) {
	memories, err := h.engine.ListAllMemories()
	if err != nil {
		// Memory store may not be enabled — return empty list
		c.JSON(http.StatusOK, gin.H{"memories": []agent.MemoryEntry{}})
		return
	}
	if memories == nil {
		memories = []agent.MemoryEntry{}
	}
	c.JSON(http.StatusOK, gin.H{"memories": memories})
}

// SearchMemories searches memories across projects by keyword.
func (h *Handler) SearchMemories(c *gin.Context) {
	query := c.Query("q")
	projectID := c.Query("project_id")
	if projectID == "" {
		projectID = "_global"
	}
	memories, err := h.engine.SearchMemories(projectID, query, 20)
	if err != nil {
		c.JSON(http.StatusOK, gin.H{"memories": []agent.MemoryEntry{}})
		return
	}
	if memories == nil {
		memories = []agent.MemoryEntry{}
	}
	c.JSON(http.StatusOK, gin.H{"memories": memories, "count": len(memories)})
}

// GetStrategyHandler returns the details of a named strategy.
func (h *Handler) GetStrategyHandler(c *gin.Context) {
	name := c.Param("name")
	strat, err := h.engine.GetStrategy(name)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"name":             strat.Name,
		"description":      strat.Description,
		"steps":            strat.Steps,
		"synthesis_prompt": strat.SynthesisPrompt,
	})
}

// maskAPIKey returns a masked version of an API key.
func maskAPIKey(key string) string {
	if len(key) > 8 {
		return key[:4] + strings.Repeat("*", len(key)-8) + key[len(key)-4:]
	}
	if key != "" {
		return "****"
	}
	return ""
}

// UpdateFlagHandler updates a single feature flag at runtime.
func (h *Handler) UpdateFlagHandler(c *gin.Context) {
	var req struct {
		Key   string `json:"key" binding:"required"`
		Value any    `json:"value" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.engine.SetFeatureFlag(req.Key, req.Value)
	c.JSON(http.StatusOK, gin.H{"status": "updated", "key": req.Key, "value": req.Value})
}

// ListProvidersHandler returns all registered LLM providers.
func (h *Handler) ListProvidersHandler(c *gin.Context) {
	reg := h.engine.ProviderRegistry()
	if reg == nil {
		c.JSON(http.StatusOK, gin.H{"providers": []any{}, "default": ""})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"providers": reg.Info(),
		"default":   reg.Default(),
	})
}

// GetProviderBindingsHandler returns the current component→provider bindings.
func (h *Handler) GetProviderBindingsHandler(c *gin.Context) {
	reg := h.engine.ProviderRegistry()
	if reg == nil {
		c.JSON(http.StatusOK, gin.H{"bindings": map[string]any{}, "default_provider": ""})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"bindings":         reg.BindingDetails(),
		"default_provider": reg.Default(),
	})
}

// UpdateProviderBindingsHandler updates component→provider bindings at runtime.
// Only affects new sessions — running sessions keep their current provider.
func (h *Handler) UpdateProviderBindingsHandler(c *gin.Context) {
	reg := h.engine.ProviderRegistry()
	if reg == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "provider registry not available"})
		return
	}

	var req map[string]string
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	updated := make(map[string]string)
	var errs []string
	for component, providerName := range req {
		if err := reg.SetBinding(component, providerName); err != nil {
			errs = append(errs, err.Error())
		} else {
			updated[component] = providerName
		}
	}

	if len(errs) > 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":   "some bindings failed",
			"details": errs,
			"updated": updated,
		})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"status":   "updated",
		"bindings": reg.BindingDetails(),
	})
}

// GetToolRoutesHandler returns the Per-Tool LLM routing table.
func (h *Handler) GetToolRoutesHandler(c *gin.Context) {
	reg := h.engine.ProviderRegistry()
	if reg == nil {
		c.JSON(http.StatusOK, gin.H{"routes": map[string]any{}, "routable_tools": []string{}})
		return
	}

	// Find all tools implementing LLMAwareTool
	var routableTools []string
	loop := h.engine.Loop()
	if loop != nil && loop.Registry() != nil {
		for _, tool := range loop.Registry().List() {
			if _, ok := tool.(agent.LLMAwareTool); ok {
				routableTools = append(routableTools, tool.Name())
			}
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"routes":         reg.ToolRouteDetails(),
		"routable_tools": routableTools,
	})
}

// UpdateToolRoutesHandler updates Per-Tool LLM routes.
func (h *Handler) UpdateToolRoutesHandler(c *gin.Context) {
	reg := h.engine.ProviderRegistry()
	if reg == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "provider registry not available"})
		return
	}

	var req map[string]string
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	updated := make(map[string]string)
	var errs []string
	for toolName, providerName := range req {
		if providerName == "" {
			// Empty value = remove route
			reg.RemoveToolRoute(toolName)
			updated[toolName] = "(removed)"
		} else if err := reg.SetToolRoute(toolName, providerName); err != nil {
			errs = append(errs, err.Error())
		} else {
			updated[toolName] = providerName
		}
	}

	if len(errs) > 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":   "some routes failed",
			"details": errs,
			"updated": updated,
		})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"status": "updated",
		"routes": reg.ToolRouteDetails(),
	})
}

// ListSkills returns all loaded skill definitions.
func (h *Handler) ListSkills(c *gin.Context) {
	skills := h.engine.ListSkillDefinitions()
	c.JSON(http.StatusOK, gin.H{"skills": skills})
}

// GetSkill returns a single skill definition.
func (h *Handler) GetSkill(c *gin.Context) {
	slug := c.Param("slug")
	skill, ok := h.engine.GetSkillDefinition(slug)
	if !ok {
		c.JSON(http.StatusNotFound, gin.H{"error": "skill not found: " + slug})
		return
	}
	c.JSON(http.StatusOK, skill)
}

type runSkillRequest struct {
	Skill string `json:"skill" binding:"required"`
	Goal  string `json:"goal"`
}

// RunSkill executes a skill on a project.
func (h *Handler) RunSkill(c *gin.Context) {
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid project id"})
		return
	}

	var req runSkillRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID, _ := middleware.GetUserID(c)

	sessionID, err := h.engine.RunSkill(c.Request.Context(), &projectID, userID, req.Skill, req.Goal)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusAccepted, gin.H{
		"session_id": sessionID,
		"status":     "pending",
		"skill":      req.Skill,
	})
}
