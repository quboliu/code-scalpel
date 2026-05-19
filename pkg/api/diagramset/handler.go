package diagramset

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler binds Service methods to gin routes.
type Handler struct {
	service *Service
}

// NewHandler returns a handler over the given service.
func NewHandler(s *Service) *Handler {
	return &Handler{service: s}
}

// RegisterRoutes installs the /diagrams/* tree under the given group. All
// endpoints require authentication via authMiddleware (caller supplies).
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	g := rg.Group("/diagrams")
	g.Use(authMiddleware)
	{
		g.GET("", h.List)
		g.POST("", h.Create)
		g.GET("/:id", h.Get)
		g.PATCH("/:id", h.Update)
		g.DELETE("/:id", h.Delete)
		g.POST("/:id/reindex", h.Reindex)
		g.POST("/search", h.Search)
	}
	// templates → diagram-sets fusion M2 (task 202605182307):
	// versions sub-tree mirrors /templates/:id/versions semantics.
	h.RegisterVersionRoutes(g)
}

// List implements GET /diagrams.
//
// Query params: q, engine, source_kind, tags (comma-separated), page, page_size.
func (h *Handler) List(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "30"))

	filter := ListFilter{
		Engine:     c.Query("engine"),
		Query:      c.Query("q"),
		SourceKind: c.Query("source_kind"),
		Page:       page,
		PageSize:   pageSize,
	}
	if raw := c.Query("tags"); raw != "" {
		parts := strings.Split(raw, ",")
		for _, p := range parts {
			if t := strings.TrimSpace(p); t != "" {
				filter.Tags = append(filter.Tags, t)
			}
		}
	}

	rows, total, err := h.service.List(filter)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list diagrams"})
		return
	}

	items := make([]DiagramSetResponse, len(rows))
	for i := range rows {
		items[i] = ToDiagramResponse(&rows[i])
	}
	c.JSON(http.StatusOK, ListDiagramSetsResponse{
		Items:    items,
		Total:    total,
		Page:     filter.Page,
		PageSize: filter.PageSize,
	})
}

// Create implements POST /diagrams.
func (h *Handler) Create(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	var req CreateDiagramSetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
		return
	}

	row, err := h.service.Create(req, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to create diagram"})
		return
	}
	c.JSON(http.StatusCreated, ToDiagramResponse(row))
}

// Get implements GET /diagrams/:id.
func (h *Handler) Get(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid diagram id"})
		return
	}

	row, err := h.service.Get(id)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to fetch diagram"})
		return
	}
	c.JSON(http.StatusOK, ToDiagramResponse(row))
}

// Update implements PATCH /diagrams/:id.
func (h *Handler) Update(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid diagram id"})
		return
	}

	var req UpdateDiagramSetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
		return
	}

	row, err := h.service.Update(id, req)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram not found"})
			return
		}
		if errors.Is(err, ErrBuiltinReadOnly) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to update diagram"})
		return
	}
	c.JSON(http.StatusOK, ToDiagramResponse(row))
}

// Delete implements DELETE /diagrams/:id.
func (h *Handler) Delete(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid diagram id"})
		return
	}

	if err := h.service.Delete(id); err != nil {
		if errors.Is(err, ErrNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram not found"})
			return
		}
		if errors.Is(err, ErrBuiltinReadOnly) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to delete diagram"})
		return
	}
	c.Status(http.StatusNoContent)
}

// Reindex implements POST /diagrams/:id/reindex.
//
// P1-β returns a placeholder JobID. P1-γ will queue a real diagramset-index
// job consumed by the background indexer.
func (h *Handler) Reindex(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid diagram id"})
		return
	}

	jobID, err := h.service.EnqueueReindex(id)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to enqueue reindex"})
		return
	}
	c.JSON(http.StatusAccepted, ReindexResponse{JobID: jobID, Status: "queued"})
}

// Search implements POST /diagrams/search.
func (h *Handler) Search(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	var req SearchDiagramSetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
		return
	}

	matches, err := h.service.Search(req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to search diagrams"})
		return
	}
	c.JSON(http.StatusOK, SearchDiagramSetsResponse{Matches: matches})
}
