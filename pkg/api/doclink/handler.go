package doclink

import (
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles document link HTTP requests.
type Handler struct {
	service *Service
}

// NewHandler creates a new doclink handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// GetOutgoing handles GET /templates/:id/links/outgoing
func (h *Handler) GetOutgoing(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	templateID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid template ID"})
		return
	}

	links, err := h.service.GetOutgoingLinks(templateID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get outgoing links"})
		return
	}

	// Preload target templates
	responses := make([]LinkResponse, len(links))
	for i, l := range links {
		responses[i] = toLinkResponse(&l, l.TargetTemplate)
	}

	c.JSON(http.StatusOK, OutgoingLinksResponse{
		Links: responses,
		Total: len(responses),
	})
}

// GetBacklinks handles GET /templates/:id/links/backlinks
func (h *Handler) GetBacklinks(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	templateID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid template ID"})
		return
	}

	links, err := h.service.GetBacklinks(templateID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get backlinks"})
		return
	}

	responses := make([]LinkResponse, len(links))
	for i, l := range links {
		responses[i] = toLinkResponse(&l, l.SourceTemplate)
	}

	c.JSON(http.StatusOK, BacklinksResponse{
		Links: responses,
		Total: len(responses),
	})
}

// Sync handles POST /templates/:id/versions/:versionId/links/sync
func (h *Handler) Sync(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	templateID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid template ID"})
		return
	}

	versionID, err := uuid.Parse(c.Param("versionId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid version ID"})
		return
	}

	var req SyncLinksRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body"})
		return
	}

	// Convert DTO to service types
	parsed := make([]ParsedLink, len(req.Links))
	for i, l := range req.Links {
		targetID, err := uuid.Parse(l.TargetTemplateID)
		if err != nil {
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid target_template_id"})
			return
		}
		parsed[i] = ParsedLink{
			TargetTemplateID: targetID,
			AnchorText:       l.AnchorText,
			ContextSnippet:   l.ContextSnippet,
			BlockIndex:       l.BlockIndex,
		}
	}

	result, err := h.service.SyncLinks(templateID, versionID, parsed)
	if err != nil {
		if errors.Is(err, ErrTemplateNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Template not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to sync links"})
		return
	}

	c.JSON(http.StatusOK, SyncLinksResponse{
		Added:   result.Added,
		Removed: result.Removed,
		Total:   result.Total,
	})
}

// Search handles GET /templates/search?q=xxx&limit=10
func (h *Handler) Search(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	query := c.Query("q")
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))

	templates, err := h.service.SearchTemplates(query, userID, limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to search templates"})
		return
	}

	items := make([]TemplateSummary, len(templates))
	for i, t := range templates {
		items[i] = TemplateSummary{
			ID:      t.ID.String(),
			Name:    t.Name,
			Slug:    t.Slug,
			Summary: t.Summary,
		}
	}

	c.JSON(http.StatusOK, gin.H{"items": items})
}

// GetGraph handles GET /templates/link-graph?center_id=xxx&depth=2
func (h *Handler) GetGraph(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	centerID, err := uuid.Parse(c.Query("center_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid center_id"})
		return
	}

	depth, _ := strconv.Atoi(c.DefaultQuery("depth", "2"))

	nodes, edges, err := h.service.GetLinkGraph(centerID, depth)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get link graph"})
		return
	}

	c.JSON(http.StatusOK, LinkGraphResponse{
		Nodes: nodes,
		Edges: edges,
	})
}

// RegisterRoutes registers doclink routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	// templates → diagram-sets fusion M6 (task 202605182307)
	dep := middleware.Deprecation(
		time.Date(2026, 6, 18, 0, 0, 0, 0, time.UTC),
		"/diagrams",
		"templates → diagram-sets fusion (task 202605182307)",
	)
	links := rg.Group("")
	links.Use(authMiddleware)
	links.Use(dep)
	{
		links.GET("/templates/:id/links/outgoing", h.GetOutgoing)
		links.GET("/templates/:id/links/backlinks", h.GetBacklinks)
		links.POST("/templates/:id/versions/:versionId/links/sync", h.Sync)
		links.GET("/templates/search", h.Search)
		links.GET("/templates/link-graph", h.GetGraph)
	}
}
