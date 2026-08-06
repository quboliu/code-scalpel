package graph

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
)

// Handler handles graph HTTP requests.
type Handler struct {
	service        *Service
	queryRateLimit gin.HandlerFunc
}

// NewHandler creates a new graph handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// WithQueryRateLimit installs a rate-limit middleware on POST /graph/query. The
// raw-Cypher escape hatch hits Neo4j directly with a fragile read-only validator,
// so it is the one graph route that must not be scriptable at full speed. Nil
// (the default, and what tests use) registers the route without a limiter.
func (h *Handler) WithQueryRateLimit(mw gin.HandlerFunc) *Handler {
	h.queryRateLimit = mw
	return h
}

// GetProjectGraph handles retrieving graph data for a project.
// @Summary Get project graph
// @Description Get the knowledge graph data for a project
// @Tags graph
// @Produce json
// @Security BearerAuth
// @Param id path string true "Project ID"
// @Param max_nodes query int false "Maximum nodes to return" default(500)
// @Success 200 {object} GraphResponse
// @Failure 401 {object} ErrorResponse
// @Failure 403 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Router /api/v1/projects/{id}/graph [get]
func (h *Handler) GetProjectGraph(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	maxNodes, _ := strconv.Atoi(c.DefaultQuery("max_nodes", "500"))
	if maxNodes < 1 || maxNodes > 5000 {
		maxNodes = 500
	}

	resp, err := h.service.GetProjectGraph(c.Request.Context(), projectID, userID, maxNodes)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get graph data"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// GetProjectInsights handles retrieving graph-derived hotspot insights for a project.
func (h *Handler) GetProjectInsights(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	resp, err := h.service.GetProjectInsights(c.Request.Context(), projectID, userID)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get graph insights"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// GetLayoutCommunities handles the L1 deterministic-map community view.
func (h *Handler) GetLayoutCommunities(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	resp, err := h.service.GetLayoutCommunities(c.Request.Context(), projectID, userID)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get layout communities"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

func (h *Handler) RebuildProjectLayout(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	status, err := h.service.RebuildProjectLayout(c.Request.Context(), projectID, userID)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		if errors.Is(err, ErrNoSuccessfulAnalysisForLayout) {
			c.JSON(http.StatusConflict, ErrorResponse{Error: "A successful analysis job is required before rebuilding layout"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to rebuild layout"})
		return
	}

	c.JSON(http.StatusAccepted, LayoutRebuildResponse{Status: status})
}

// GetInsightDrilldown handles retrieving incoming/outgoing drilldown for an insight item.
func (h *Handler) GetInsightDrilldown(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	selector := query.InsightSelector{
		Kind:   strings.TrimSpace(c.Query("kind")),
		ID:     strings.TrimSpace(c.Query("id")),
		Key:    strings.TrimSpace(c.Query("key")),
		Target: strings.TrimSpace(c.Query("target")),
	}
	if selector.Kind == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Missing drilldown kind"})
		return
	}

	resp, err := h.service.GetInsightDrilldown(c.Request.Context(), projectID, userID, selector)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get graph insight drilldown"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// GetCatalogSummary handles retrieving per-type entity counts.
func (h *Handler) GetCatalogSummary(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	resp, err := h.service.GetCatalogSummary(c.Request.Context(), projectID, userID)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get catalog summary"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// GetCatalogEntities handles retrieving a paginated entity list by type.
func (h *Handler) GetCatalogEntities(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	entityType := strings.TrimSpace(c.Query("type"))
	if entityType == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Missing type parameter"})
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	search := strings.TrimSpace(c.Query("search"))

	resp, err := h.service.GetCatalogEntities(c.Request.Context(), projectID, userID, entityType, page, pageSize, search)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// GetEntityRelations handles retrieving an entity and its relationships.
func (h *Handler) GetEntityRelations(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	elementID := strings.TrimSpace(c.Param("elementId"))
	if elementID == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Missing element ID"})
		return
	}

	resp, err := h.service.GetEntityRelations(c.Request.Context(), projectID, userID, elementID)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get entity relations"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// ExecuteQuery handles executing a user-provided Cypher query.
func (h *Handler) ExecuteQuery(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	var req CypherQueryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	resp, err := h.service.ExecuteQuery(c.Request.Context(), projectID, userID, req.Cypher)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// AskQuestion handles LLM-based Q&A. Supports both JSON and SSE (text/event-stream) responses.
func (h *Handler) AskQuestion(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	var req QARequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	// Convert DTO history to generation.Message for the service layer
	var history []generation.Message
	for _, m := range req.History {
		history = append(history, generation.Message{Role: m.Role, Content: m.Content})
	}

	// Check if client wants SSE
	accept := c.GetHeader("Accept")
	if strings.Contains(accept, "text/event-stream") {
		h.askQuestionSSE(c, projectID, userID, req.Question, req.ConversationID, history)
		return
	}

	qaCtx, qaCancel := context.WithTimeout(c.Request.Context(), 5*time.Minute)
	defer qaCancel()
	resp, err := h.service.AskQuestionWithConversation(qaCtx, projectID, userID, req.Question, req.ConversationID, history)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// askQuestionSSE handles the SSE streaming variant of QA via the unified agent loop.
// Runner 未注入（Neo4j/LLM 未配置的部署形态）时返回明确错误（ADR 0016 §三/§七 S3 cutover）。
func (h *Handler) askQuestionSSE(c *gin.Context, projectID, userID uuid.UUID, question, conversationID string, history []generation.Message) {
	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	if !h.service.unifiedQAActive() {
		writeSSEEvent(c, "error", map[string]string{"error": "QA service not available: agent runner not configured"})
		return
	}

	// Event callback: streams tool/answer/panel events to frontend.
	eventCb := func(event rag.QAEvent) {
		writeSSEEvent(c, event.Type, event.Data)
	}

	// Use a detached context with timeout so LLM calls survive SSE disconnects.
	// c.Request.Context() is canceled when the client disconnects, which would
	// abort in-flight LLM API calls and cause "context canceled" errors.
	streamCtx, streamCancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer streamCancel()

	_, uerr := h.service.AskQuestionStreamUnified(streamCtx, projectID, userID, question, conversationID, nil, eventCb)
	if uerr != nil {
		writeSSEEvent(c, "error", map[string]string{"error": uerr.Error()})
	}
}

func writeSSEEvent(c *gin.Context, event string, data any) {
	jsonData, err := json.Marshal(data)
	if err != nil {
		return
	}
	fmt.Fprintf(c.Writer, "event: %s\ndata: %s\n\n", event, jsonData)
	c.Writer.Flush()
}

// ExplainGraph handles LLM-based explanation of a subgraph.
// Supports SSE streaming when Accept header includes text/event-stream.
func (h *Handler) ExplainGraph(c *gin.Context) {
	_, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}
	_ = projectID // projectID not needed for explain, but validates route

	var req ExplainRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body"})
		return
	}

	if len(req.Nodes) == 0 {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "At least one node required"})
		return
	}

	// Check if client wants streaming
	accept := c.GetHeader("Accept")
	if strings.Contains(accept, "text/event-stream") {
		c.Header("Content-Type", "text/event-stream")
		c.Header("Cache-Control", "no-cache")
		c.Header("Connection", "keep-alive")
		c.Header("X-Accel-Buffering", "no")

		streamCtx, streamCancel := context.WithTimeout(context.Background(), 3*time.Minute)
		defer streamCancel()

		tokenCb := func(content string, done bool) {
			if content != "" {
				writeSSEEvent(c, "delta", map[string]string{"content": content})
			}
			if done {
				writeSSEEvent(c, "done", map[string]any{})
			}
		}

		_, err := h.service.ExplainGraph(streamCtx, req, tokenCb)
		if err != nil {
			writeSSEEvent(c, "error", map[string]string{"error": err.Error()})
		}
		return
	}

	// Non-streaming
	answer, err := h.service.ExplainGraph(c.Request.Context(), req, nil)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, map[string]string{"answer": answer})
}

// GetFileGraph handles retrieving graph data scoped to a file.
func (h *Handler) GetFileGraph(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	filePath := c.Query("path")
	if filePath == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Missing 'path' query parameter"})
		return
	}

	resp, err := h.service.GetFileGraph(c.Request.Context(), projectID, userID, filePath)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// GetFunctionCFG handles retrieving the control flow graph for a specific function.
func (h *Handler) GetFunctionCFG(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	functionID := c.Query("function_id")
	if functionID == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Missing 'function_id' query parameter"})
		return
	}

	resp, err := h.service.GetFunctionCFG(c.Request.Context(), projectID, userID, functionID)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// GetPackageGraph handles retrieving package-level graph data for a project.
func (h *Handler) GetPackageGraph(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	resp, err := h.service.GetPackageGraph(c.Request.Context(), projectID, userID)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get package graph"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// GetPackageStructure handles retrieving internal structure of a specific package.
func (h *Handler) GetPackageStructure(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	packageName := c.Param("packageName")
	if packageName == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Missing package name"})
		return
	}

	resp, err := h.service.GetPackageStructure(c.Request.Context(), projectID, userID, packageName)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get package structure"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// GetMapEntityInsight handles lazy generation/cache lookup for clicked map entities.
func (h *Handler) GetMapEntityInsight(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	var req GraphMapInsightRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	resp, err := h.service.GetMapEntityInsight(c.Request.Context(), projectID, userID, req)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		if errors.Is(err, ErrGraphMapInsightContextTooLarge) || errors.Is(err, ErrGraphMapInsightInvalidRequest) {
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get map entity insight"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// RegisterRoutes registers graph routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	projects := rg.Group("/projects")
	projects.Use(authMiddleware)
	{
		projects.GET("/:id/graph/packages/:packageName/structure", h.GetPackageStructure)
		projects.GET("/:id/graph/packages", h.GetPackageGraph)
		if h.queryRateLimit != nil {
			projects.POST("/:id/graph/query", h.queryRateLimit, h.ExecuteQuery)
		} else {
			projects.POST("/:id/graph/query", h.ExecuteQuery)
		}
		projects.POST("/:id/graph/qa", h.AskQuestion)
		projects.POST("/:id/graph/explain", h.ExplainGraph)
		projects.GET("/:id/graph/schema", h.GetGraphSchema)
		projects.GET("/:id/graph/statistics", h.GetGraphStatistics)
		projects.GET("/:id/graph/search", h.SearchGraph)
		projects.GET("/:id/graph/neighbors", h.GetGraphNeighbors)
		projects.GET("/:id/graph/subgraph", h.GetGraphSubgraph)
		projects.GET("/:id/graph/communities/:communityID/members", h.GetGraphCommunityMembers)
		projects.GET("/:id/graph/cfg", h.GetFunctionCFG)
		projects.GET("/:id/graph/file", h.GetFileGraph)
		projects.GET("/:id/graph/catalog/summary", h.GetCatalogSummary)
		projects.GET("/:id/graph/catalog/entity/:elementId/relations", h.GetEntityRelations)
		projects.GET("/:id/graph/catalog", h.GetCatalogEntities)
		projects.GET("/:id/graph/insights/drilldown", h.GetInsightDrilldown)
		projects.GET("/:id/graph/insights", h.GetProjectInsights)
		projects.POST("/:id/graph/layout/rebuild", h.RebuildProjectLayout)
		projects.GET("/:id/graph/layout/communities", h.GetLayoutCommunities)
		projects.GET("/:id/graph/code", h.GetCardsUaCodeGraph)
		projects.GET("/:id/graph/domain", h.GetCardsUaDomainGraph)
		projects.GET("/:id/graph/knowledge", h.GetCardsUaKnowledgeGraph)
		projects.POST("/:id/graph/map/insight", h.GetMapEntityInsight)
		// 地图 GeoJSON（ADR 0023 修订三 / M2）：MapLibre 渲染源，从固化布局产 lng/lat 几何。
		projects.GET("/:id/graph/map/geojson", h.GetMapGeoJSONHandler)
		// 地图瓦片分发（ADR 0023 / 设计 D6）：manifest + 批量瓦片（R2，留 dormant，前端不再消费）。
		projects.GET("/:id/graph/map/manifest", h.GetMapManifestHandler)
		projects.GET("/:id/graph/map/tiles", h.GetMapTilesHandler)
		projects.GET("/:id/graph", h.GetProjectGraph)

		// Analysis API
		analysis := projects.Group("/:id/graph/analysis")
		{
			// Navigation
			analysis.GET("/packages", h.ListPackages)
			analysis.GET("/package-contents", h.ListPackageContents)
			analysis.GET("/entity", h.GetEntityDetail)
			analysis.GET("/file-declarations", h.GetFileDeclarations)

			// Dependency
			analysis.GET("/imports", h.GetPackageImports)
			analysis.GET("/transitive-deps", h.GetTransitiveDeps)
			analysis.GET("/circular-deps", h.DetectCircularDeps)

			// Call chain
			analysis.GET("/callers", h.GetCallers)
			analysis.GET("/callees", h.GetCallees)
			analysis.GET("/call-path", h.GetCallPath)
			analysis.GET("/all-paths", h.GetGraphAllPaths)
			analysis.GET("/call-hotspots", h.GetCallHotspots)

			// Impact
			analysis.GET("/impact", h.AnalyzeImpact)

			// Interface & Type
			analysis.GET("/implementations", h.GetImplementations)
			analysis.GET("/interfaces-of", h.GetInterfacesOf)

			// Data flow
			analysis.GET("/field-access", h.GetFieldAccess)
			analysis.GET("/write-conflicts", h.DetectWriteConflicts)

			// Quality
			analysis.GET("/complexity", h.GetComplexityReport)
			analysis.GET("/dead-code", h.DetectDeadCode)
			analysis.GET("/coupling", h.GetCouplingReport)

			// Concurrency
			analysis.GET("/goroutines", h.GetGoroutineLaunches)

			// Snapshots
			analysis.GET("/snapshots", h.ListSnapshots)
			analysis.GET("/snapshots/diff", h.GetSnapshotDiff)
		}

		// Bookmarks（M4 收藏书签）
		projects.GET("/:id/graph/bookmarks", h.ListBookmarks)
		projects.POST("/:id/graph/bookmarks", h.CreateBookmark)
		projects.PATCH("/:id/graph/bookmarks/:bookmarkID", h.UpdateBookmark)
		projects.DELETE("/:id/graph/bookmarks/:bookmarkID", h.DeleteBookmark)
	}
}
