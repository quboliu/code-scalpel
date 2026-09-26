// Package agent provides HTTP handlers for the agent analysis API.
package agent

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
	memorycore "github.com/quboliu/code-scalpel/backend/pkg/memory"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
)

// Handler handles agent-related HTTP requests.
type Handler struct {
	engine        *agent.Engine
	genCfg        config.GenerationConfig
	memory        *memorycore.Store
	runtimeConfig *runtimeconfig.Store
	admin         authz.AdminChecker
}

// NewHandler creates a new agent handler.
func NewHandler(engine *agent.Engine, genCfg ...config.GenerationConfig) *Handler {
	h := &Handler{engine: engine}
	if len(genCfg) > 0 {
		h.genCfg = genCfg[0]
	}
	return h
}

// WithAdminChecker 注入平台管理员判定器（task 202607120521 / R9）。
//
// 不注入时，requireAdmin 会 **fail-closed 拒绝所有特权操作**——宁可让管理页面不可用，
// 也不能让任何注册用户改动全平台配置。
func (h *Handler) WithAdminChecker(checker authz.AdminChecker) *Handler {
	h.admin = checker
	return h
}

// requireAdmin 取得调用者身份并校验其平台管理员特权。
//
// 这三条特权路由（PUT /agent/flags、/agent/provider-bindings、/agent/tool-routes）改的是
// **进程全局**的 agent 状态，影响全平台所有用户。它们此前只挂 authMiddleware，任何注册
// 用户都能打——授权路由门抓到的 R9。
func (h *Handler) requireAdmin(c *gin.Context) bool {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return false
	}
	// fail-closed：判定器没接上 = 一律拒绝，不是一律放行。
	if h.admin == nil || !h.admin.IsAdmin(c.Request.Context(), userID) {
		c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
			"error": "This operation changes platform-wide configuration and requires an administrator",
		})
		return false
	}
	return true
}

func (h *Handler) WithMemoryStore(store *memorycore.Store) *Handler {
	h.memory = store
	return h
}

func (h *Handler) WithRuntimeConfig(store *runtimeconfig.Store) *Handler {
	h.runtimeConfig = store
	return h
}

// RegisterRoutes registers agent routes on the given router group.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	// Project-scoped endpoints
	projects := rg.Group("/projects/:id/agent", authMiddleware)
	projects.POST("/analyze", h.Analyze)
	projects.POST("/ask", h.Ask)
	projects.POST("/run", h.RunSkill) // Unified skill run endpoint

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

	// Skill CRUD (unified — task 202605200632-unify-skill-set)
	skills := rg.Group("/agent/skills", authMiddleware)
	skills.GET("", h.ListSkills)
	skills.GET("/:slug", h.GetSkill)
	skills.POST("", h.CreateSkillHandler)
	skills.PUT("/:id", h.UpdateSkillHandler)
	skills.DELETE("/:id", h.DeleteSkillHandler)
	skills.POST("/:id/copy", h.CopySkillHandler)
	skills.POST("/from-qa", h.SaveQAAsDeck)

	// Tools listing
	rg.GET("/agent/tools", authMiddleware, h.ListToolsHandler)

	// Save a finished session as a reusable skill
	sessions.POST("/:session_id/save-as-deck", h.SaveSessionAsDeck)

	// Memory endpoints
	memory := rg.Group("/projects/:id/agent/memory", authMiddleware)
	memory.GET("", h.ListMemories)
	memory.POST("", h.CreateMemory)
	memory.DELETE("/:memory_id", h.DeleteMemory)
	rg.GET("/agent/memory/search", authMiddleware, h.SearchMemories)

	// Workbench endpoints
	rg.GET("/agent/config", authMiddleware, h.GetConfigHandler)
	rg.PUT("/agent/config/generation", authMiddleware, h.UpdateGenerationConfigHandler)
	rg.PUT("/agent/config/embedding", authMiddleware, h.UpdateEmbeddingConfigHandler)
	rg.PUT("/agent/config/vision", authMiddleware, h.UpdateVisionConfigHandler)
	rg.PUT("/agent/flags", authMiddleware, h.UpdateFlagHandler)
	rg.GET("/agent/memory", authMiddleware, h.ListAllMemoriesHandler)
	rg.POST("/agent/memory/:memory_id/promote", authMiddleware, h.PromoteMemory)
	rg.DELETE("/agent/memory/:memory_id", authMiddleware, h.DeleteAnyMemory)
	rg.GET("/agent/strategies/:name", authMiddleware, h.GetStrategyHandler)

	// Multi-LLM provider endpoints
	rg.GET("/agent/providers", authMiddleware, h.ListProvidersHandler)
	rg.GET("/agent/provider-bindings", authMiddleware, h.GetProviderBindingsHandler)
	rg.PUT("/agent/provider-bindings", authMiddleware, h.UpdateProviderBindingsHandler)

	// Per-Tool LLM routing
	rg.GET("/agent/tool-routes", authMiddleware, h.GetToolRoutesHandler)
	rg.PUT("/agent/tool-routes", authMiddleware, h.UpdateToolRoutesHandler)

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

	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	if _, err := h.engine.GetVisibleSkill(userID, req.Strategy); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": fmt.Sprintf("skill not found: %s", req.Strategy)})
		return
	}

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

	// References / Command 是共享 Composer 的结构化负载（ADR 0015 §四 / §八，
	// 03 §A.2 冻结契约）。加法、向后兼容：老客户端不传则行为与原 Ask 完全一致。
	// 后端 owner-scoped 按 kind 水合（codeset 只注句柄；小资源限额 inline），
	// command.skill_slug 的 prompt 拌进本轮（arm-the-turn）。
	References []agent.Reference        `json:"references,omitempty"`
	Command    *agent.CommandInvocation `json:"command,omitempty"`

	// ConversationID 是前端客户端 mint 的真 UUID 会话身份（ADR 0016 §五，仿 Draw
	// 的 crypto.randomUUID() 模式）。携带真 UUID → 统一循环按 conversation_id 加载/
	// 持久化跨轮记忆；缺省或非 UUID → Ask 仍单轮（零回归，老前端不受影响）。
	ConversationID string `json:"conversation_id,omitempty"`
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

	// 会话身份（ADR 0016 §五）：仅当前端送来可解析的真 UUID 才作为跨轮记忆的会话键；
	// 缺省 / 非法（如老前端不传）→ uuid.Nil → Ask 仍单轮（零回归）。
	var conversationID uuid.UUID
	if cid := strings.TrimSpace(req.ConversationID); cid != "" {
		if parsed, perr := uuid.Parse(cid); perr == nil {
			conversationID = parsed
		}
	}

	sessionID, err := h.engine.RunAskWithContext(c.Request.Context(), projectID, userID, req.Query, req.References, req.Command, conversationID, req.Options)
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

	userID, _ := middleware.GetUserID(c)
	result, err := h.engine.GetOwnedSession(userID, sessionID)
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

	userID, _ := middleware.GetUserID(c)
	steps, err := h.engine.GetOwnedSteps(userID, sessionID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "session not found"})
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

	userID, _ := middleware.GetUserID(c)
	if err := h.engine.CancelOwnedSession(userID, sessionID); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "session not found"})
		return
	}
	session, err := h.engine.GetOwnedSession(userID, sessionID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"status": session.Status})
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
	userID, _ := middleware.GetUserID(c)
	session, err := h.engine.GetOwnedSession(userID, sessionID)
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
	if session.Status == "success" || session.Status == "failed" || session.Status == "canceled" {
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

	userID, _ := middleware.GetUserID(c)
	sessions, err := h.engine.ListOwnedSessions(projectID, userID, 20)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"sessions": sessions})
}

// runSkillRequest is the unified request body for running a skill.
type runSkillRequest struct {
	Skill            string            `json:"skill" binding:"required"`
	Goal             string            `json:"goal,omitempty"`
	SourceJobID      string            `json:"source_job_id,omitempty"`
	OutputLanguage   string            `json:"output_language,omitempty"`
	Options          map[string]string `json:"options,omitempty"`
	ParentArtifactID string            `json:"parent_artifact_id,omitempty"`
}

// RunSkill runs a skill session (unified endpoint for both analysis and generation).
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

	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	skill, err := h.engine.GetVisibleSkill(userID, req.Skill)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": fmt.Sprintf("skill not found: %s", req.Skill)})
		return
	}

	// Build input JSON from request
	inputMap := map[string]any{
		"skill": req.Skill,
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

	sessionID, err := h.engine.RunSkill(c.Request.Context(), projectID, userID, skill, string(inputJSON), req.Options)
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

// ListSkills returns available skills.
//
// 可选过滤（ADR 0015 §七 / 03 §A.4）：
//   - ?target_type=<draw|document|codeset>：按 target_type 过滤。
//   - ?engine=<opt>：按 config->>'engine' 过滤（draw 引擎命令用）。
//   - ?scope=<任意值>：仅为兼容保留，过滤参数只能收窄，绝不能绕过 actor 的
//     public ∪ own 可见性范围。
func (h *Handler) ListSkills(c *gin.Context) {
	targetType := c.Query("target_type")
	engine := c.Query("engine")
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	userID, _ := middleware.GetUserID(c)

	filter := agent.SkillFilter{
		TargetType: targetType,
		Engine:     engine,
		UserID:     userID,
	}

	skills, err := h.engine.ListVisibleSkills(userID, filter)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"skills": skills})
}

// GetSkill returns a single skill by slug.
func (h *Handler) GetSkill(c *gin.Context) {
	slug := c.Param("slug")
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	skill, err := h.engine.GetVisibleSkill(userID, slug)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": fmt.Sprintf("skill not found: %s", slug)})
		return
	}
	c.JSON(http.StatusOK, skill)
}

// --- Skill CRUD Handlers ---

type createSkillRequest struct {
	Name          string                   `json:"name" binding:"required"`
	Slug          string                   `json:"slug"`
	Description   string                   `json:"description"`
	Namespace     string                   `json:"namespace"`
	Category      string                   `json:"category"`
	TargetType    string                   `json:"target_type"`
	ExecutionMode string                   `json:"execution_mode"`
	AllowedTools  []string                 `json:"allowed_tools"`
	Steps         []map[string]interface{} `json:"steps"`
	Prompt        string                   `json:"prompt"`
	OutputFormat  string                   `json:"output_format"`
	Config        json.RawMessage          `json:"config"`
	ModelProvider string                   `json:"model_provider"`
	ModelName     string                   `json:"model_name"`
	Icon          string                   `json:"icon"`
	Color         string                   `json:"color"`
}

func (h *Handler) CreateSkillHandler(c *gin.Context) {
	var req createSkillRequest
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
	targetType := req.TargetType
	if targetType == "" {
		targetType = models.SkillTargetCodeset
	}
	configJSON := "{}"
	if len(req.Config) > 0 {
		configJSON = string(req.Config)
	}

	stepsJSON, _ := json.Marshal(req.Steps)
	toolsJSON, _ := json.Marshal(req.AllowedTools)

	deck := &models.Skill{
		Name:          req.Name,
		Slug:          req.Slug,
		Description:   req.Description,
		Namespace:     normalizeSkillNamespace(req.Namespace, targetType),
		Category:      category,
		TargetType:    targetType,
		ExecutionMode: executionMode,
		AllowedTools:  string(toolsJSON),
		Steps:         string(stepsJSON),
		Prompt:        req.Prompt,
		OutputFormat:  outputFormat,
		Config:        configJSON,
		ModelProvider: req.ModelProvider,
		ModelName:     req.ModelName,
		Visibility:    "private",
		OwnerID:       userID,
		Status:        "active",
		Icon:          req.Icon,
		Color:         req.Color,
	}

	if err := h.engine.CreateSkill(deck); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, deck)
}

func (h *Handler) UpdateSkillHandler(c *gin.Context) {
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

	// Convert array/object fields (steps, allowed_tools, config) to JSON strings
	// for storage in their jsonb columns; scalar fields are passed through.
	updates := make(map[string]any)
	for key, val := range body {
		switch key {
		case "steps", "allowed_tools", "config":
			jsonBytes, _ := json.Marshal(val)
			updates[key] = string(jsonBytes)
		case "name", "description", "category", "execution_mode", "prompt",
			"output_format", "icon", "color", "status", "target_type",
			"model_provider", "model_name":
			updates[key] = val
		case "namespace":
			if namespace, ok := val.(string); ok {
				updates[key] = normalizeSkillNamespace(namespace, "")
			}
		}
	}

	userID, _ := middleware.GetUserID(c)
	if err := h.engine.UpdateSkill(id, userID, updates); err != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
		return
	}

	deck, _ := h.engine.GetSkillByID(id)
	c.JSON(http.StatusOK, deck)
}

func normalizeSkillNamespace(namespace string, targetType string) string {
	switch strings.TrimSpace(namespace) {
	case models.SkillNamespaceDoc:
		return models.SkillNamespaceDoc
	case models.SkillNamespaceCommon:
		return models.SkillNamespaceCommon
	case models.SkillNamespaceCode:
		return models.SkillNamespaceCode
	case models.SkillNamespaceDraw:
		return models.SkillNamespaceDraw
	case models.SkillNamespaceSystem:
		return models.SkillNamespaceSystem
	}
	if targetType == models.SkillTargetDocument {
		return models.SkillNamespaceDoc
	}
	return models.SkillNamespaceCode
}

func (h *Handler) DeleteSkillHandler(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid deck id"})
		return
	}

	userID, _ := middleware.GetUserID(c)
	if err := h.engine.DeleteSkill(id, userID); err != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "archived"})
}

type copySkillRequest struct {
	Name string `json:"name" binding:"required"`
	Slug string `json:"slug"`
	// ProjectID, when set, binds the copy to a code project (codeset) so it
	// becomes an editable, project-scoped skill. Optional — empty = global copy.
	ProjectID string `json:"project_id"`
}

func (h *Handler) CopySkillHandler(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid deck id"})
		return
	}

	var req copySkillRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var projectID *uuid.UUID
	if req.ProjectID != "" {
		pid, err := uuid.Parse(req.ProjectID)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid project_id"})
			return
		}
		projectID = &pid
	}

	userID, _ := middleware.GetUserID(c)
	deck, err := h.engine.CopySkill(id, req.Name, req.Slug, userID, projectID)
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

	deck := &models.Skill{
		Name:          req.Name,
		Slug:          req.Slug,
		Description:   req.Description,
		Category:      "custom",
		ExecutionMode: "freeform",
		AllowedTools:  string(toolsJSON),
		Steps:         "[]",
		Prompt:        req.Question,
		OutputFormat:  "markdown_report",
		Visibility:    "private",
		OwnerID:       userID,
		Status:        "active",
		Icon:          req.Icon,
		Color:         req.Color,
	}

	if err := h.engine.CreateSkill(deck); err != nil {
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
	userID, _ := middleware.GetUserID(c)
	memories, err := h.engine.ListMemories(c.Request.Context(), userID, projectID)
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

type pgMemoryResponse struct {
	ID         string         `json:"id"`
	Scope      string         `json:"scope"`
	OwnerID    string         `json:"owner_id"`
	ProjectID  string         `json:"project_id,omitempty"`
	Kind       string         `json:"kind"`
	Title      string         `json:"title"`
	Content    string         `json:"content"`
	Source     string         `json:"source"`
	Meta       map[string]any `json:"meta,omitempty"`
	LastUsedAt time.Time      `json:"last_used_at"`
	UseCount   int            `json:"use_count"`
	CreatedAt  time.Time      `json:"created_at"`
	UpdatedAt  time.Time      `json:"updated_at"`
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

	userID, _ := middleware.GetUserID(c)
	if err := h.engine.CreateMemory(c.Request.Context(), userID, entry); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"memory": entry})
}

// DeleteMemory removes a memory entry.
func (h *Handler) DeleteMemory(c *gin.Context) {
	memoryID := c.Param("memory_id")
	userID, _ := middleware.GetUserID(c)
	if err := h.engine.DeleteMemory(c.Request.Context(), userID, memoryID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "deleted"})
}

func (h *Handler) PromoteMemory(c *gin.Context) {
	if h.memory == nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "memory store not enabled"})
		return
	}
	userID, ok := middleware.GetUserID(c)
	if !ok {
		return
	}
	id, err := uuid.Parse(c.Param("memory_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid memory id"})
		return
	}
	if err := h.memory.Promote(c.Request.Context(), userID, id); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "promoted"})
}

func (h *Handler) DeleteAnyMemory(c *gin.Context) {
	if h.memory == nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "memory store not enabled"})
		return
	}
	userID, ok := middleware.GetUserID(c)
	if !ok {
		return
	}
	id, err := uuid.Parse(c.Param("memory_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid memory id"})
		return
	}
	if err := h.memory.Delete(c.Request.Context(), userID, id); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "deleted"})
}

// GetConfigHandler returns the current agent + AI runtime configuration.
func (h *Handler) GetConfigHandler(c *gin.Context) {
	agentCfg := config.AgentConfig{}
	if h.engine != nil {
		agentCfg = h.engine.AgentConfig()
	}

	var ai runtimeconfig.PublicSnapshot
	if h.runtimeConfig != nil {
		snap, err := h.runtimeConfig.Effective(c.Request.Context())
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		ai = snap.Public()
	} else {
		ai = runtimeconfig.EnvSnapshot(&config.Config{Generation: h.genCfg}).Public()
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
		"generation":        ai.Generation,
		"embedding":         ai.Embedding,
		"vision":            ai.Vision,
		"vision_available":  ai.VisionAvailable,
		"vision_source":     ai.VisionSource,
		"config_source":     ai.Source,
		"config_updated_at": ai.UpdatedAt,
		"feature_flags":     map[string]any{},
	}
	if h.engine != nil {
		resp["feature_flags"] = h.engine.GetFeatureFlags()
	}
	// Include multi-provider info if registry is available
	if h.engine != nil {
		if reg := h.engine.ProviderRegistry(); reg != nil {
			resp["providers"] = reg.Info()
			resp["bindings"] = reg.BindingDetails()
			resp["default_provider"] = reg.Default()
		}
		resp["token_stats"] = h.engine.TokenStats()
	}
	c.JSON(http.StatusOK, resp)
}

func (h *Handler) UpdateGenerationConfigHandler(c *gin.Context) {
	// R9：写全局 runtime_configs（含 LLM API key 与 endpoint），影响全平台，必须是平台管理员。
	// 注意：本函数原本也调用 GetUserID，但那只是为了记 updated_by 审计字段——
	// **取身份不等于做授权**。这正是授权门断言 C 的能力边界所在。
	if !h.requireAdmin(c) {
		return
	}
	if h.runtimeConfig == nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "runtime config store is not configured"})
		return
	}
	var req runtimeconfig.GenerationPatch
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	userID, ok := middleware.GetUserID(c)
	var updatedBy *uuid.UUID
	if ok {
		updatedBy = &userID
	}
	snap, err := h.runtimeConfig.UpdateGeneration(c.Request.Context(), req, updatedBy)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "updated", "config": snap.Public()})
}

func (h *Handler) UpdateEmbeddingConfigHandler(c *gin.Context) {
	// R9：写全局 embedding 配置，影响全平台，必须是平台管理员。
	// 注意：本函数原本也调用 GetUserID，但那只是为了记 updated_by 审计字段——
	// **取身份不等于做授权**。这正是授权门断言 C 的能力边界所在。
	if !h.requireAdmin(c) {
		return
	}
	if h.runtimeConfig == nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "runtime config store is not configured"})
		return
	}
	var req runtimeconfig.EmbeddingPatch
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	userID, ok := middleware.GetUserID(c)
	var updatedBy *uuid.UUID
	if ok {
		updatedBy = &userID
	}
	snap, err := h.runtimeConfig.UpdateEmbedding(c.Request.Context(), req, updatedBy)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "updated", "config": snap.Public()})
}

func (h *Handler) UpdateVisionConfigHandler(c *gin.Context) {
	// R9：写全局 vision 配置，影响全平台，必须是平台管理员。
	// 注意：本函数原本也调用 GetUserID，但那只是为了记 updated_by 审计字段——
	// **取身份不等于做授权**。这正是授权门断言 C 的能力边界所在。
	if !h.requireAdmin(c) {
		return
	}
	if h.runtimeConfig == nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "runtime config store is not configured"})
		return
	}
	var req runtimeconfig.VisionPatch
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	userID, ok := middleware.GetUserID(c)
	var updatedBy *uuid.UUID
	if ok {
		updatedBy = &userID
	}
	snap, err := h.runtimeConfig.UpdateVision(c.Request.Context(), req, updatedBy)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "updated", "config": snap.Public()})
}

// ListAllMemoriesHandler returns memories across all projects.
func (h *Handler) ListAllMemoriesHandler(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	if h.memory != nil {
		limit, _ := strconv.Atoi(c.Query("limit"))
		if limit <= 0 || limit > 500 {
			limit = 100
		}
		scope := memorycore.Scope(c.Query("scope"))
		if scope == "" {
			memories, err := h.memory.ListAll(c.Request.Context(), userID, limit)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
				return
			}
			c.JSON(http.StatusOK, gin.H{"memories": pgMemoryResponses(memories)})
			return
		}
		q := memorycore.Query{
			OwnerID: userID,
			Scope:   scope,
			Kind:    memorycore.Kind(c.Query("kind")),
			Limit:   limit,
		}
		if projectRaw := strings.TrimSpace(c.Query("project_id")); projectRaw != "" {
			if projectID, err := uuid.Parse(projectRaw); err == nil && projectID != uuid.Nil {
				q.ProjectID = &projectID
			}
		}
		memories, err := h.memory.List(c.Request.Context(), q)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		source := strings.TrimSpace(c.Query("source"))
		if source != "" {
			filtered := memories[:0]
			for i := range memories {
				mem := memories[i]
				if string(mem.Source) == source {
					filtered = append(filtered, mem)
				}
			}
			memories = filtered
		}
		c.JSON(http.StatusOK, gin.H{"memories": pgMemoryResponses(memories)})
		return
	}
	memories, err := h.engine.ListAllMemories(c.Request.Context(), userID)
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

func pgMemoryResponses(memories []memorycore.Memory) []pgMemoryResponse {
	out := make([]pgMemoryResponse, len(memories))
	for i := range memories {
		mem := memories[i]
		projectID := ""
		if mem.ProjectID != nil {
			projectID = mem.ProjectID.String()
		}
		out[i] = pgMemoryResponse{
			ID:         mem.ID.String(),
			Scope:      string(mem.Scope),
			OwnerID:    mem.OwnerID.String(),
			ProjectID:  projectID,
			Kind:       string(mem.Kind),
			Title:      mem.Title,
			Content:    mem.Content,
			Source:     string(mem.Source),
			Meta:       mem.Meta,
			LastUsedAt: mem.LastUsedAt,
			UseCount:   mem.UseCount,
			CreatedAt:  mem.CreatedAt,
			UpdatedAt:  mem.UpdatedAt,
		}
	}
	return out
}

// SearchMemories searches memories across projects by keyword.
func (h *Handler) SearchMemories(c *gin.Context) {
	query := c.Query("q")
	projectID := c.Query("project_id")
	if projectID == "" {
		projectID = ""
	}
	userID, _ := middleware.GetUserID(c)
	memories, err := h.engine.SearchMemories(c.Request.Context(), userID, projectID, query, 20)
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
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	skill, err := h.engine.GetVisibleSkill(userID, name)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": fmt.Sprintf("unknown skill: %s", name)})
		return
	}
	start, err := agent.SkillToStrategy(skill)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"name":        start.Name,
		"description": start.Description,
		"steps":       start.Steps,
		"prompt":      start.Prompt,
	})
}

// UpdateFlagHandler updates a single feature flag at runtime.
func (h *Handler) UpdateFlagHandler(c *gin.Context) {
	// R9：变更进程全局 agent 状态，必须是平台管理员。
	if !h.requireAdmin(c) {
		return
	}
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
	// R9：变更进程全局 agent 状态，必须是平台管理员。
	if !h.requireAdmin(c) {
		return
	}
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
	// R9：变更进程全局 agent 状态，必须是平台管理员。
	if !h.requireAdmin(c) {
		return
	}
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

// --- end of handlers ---
