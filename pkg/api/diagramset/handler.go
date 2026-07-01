package diagramset

import (
	"errors"
	"io"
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

// RegisterRoutes installs the /diagrams/* tree under the given group. Mutating
// and JSON endpoints require authentication; thumbnail serving accepts optional
// authentication so browser-loaded public builtin images keep working while
// logged-in fetch callers can access their own pre-rendered previews.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc, optionalAuthMiddleware gin.HandlerFunc) {
	g := rg.Group("/diagrams")
	g.Use(authMiddleware)
	{
		g.GET("", h.List)
		g.POST("", h.Create)
		g.GET("/:id", h.Get)
		g.PATCH("/:id", h.Update)
		g.DELETE("/:id", h.Delete)
		g.POST("/:id/publish", h.Publish)
		g.POST("/:id/unpublish", h.Unpublish)
		g.POST("/:id/reindex", h.Reindex)
		g.POST("/:id/fork", h.Fork)
		g.POST("/search", h.Search)
	}
	// templates → diagram-sets fusion M2 (task 202605182307):
	// versions sub-tree mirrors /templates/:id/versions semantics.
	h.RegisterVersionRoutes(g)

	// Thumbnail proxy is registered outside the required-auth group: public
	// builtin <img> requests arrive without Bearer, while owner/ai_generated
	// cards fetch the same URL with Authorization and receive owner-scoped SVGs.
	if optionalAuthMiddleware != nil {
		rg.GET("/diagrams/:id/thumbnail", optionalAuthMiddleware, h.Thumbnail)
	} else {
		rg.GET("/diagrams/:id/thumbnail", h.Thumbnail)
	}
}

// Thumbnail implements GET /diagrams/:id/thumbnail.
//
// It streams the pre-rendered SVG from object storage with long-lived cache
// headers, so the /diagram-sets cards load previews as plain cacheable <img>
// instead of rendering each diagram client-side on every visit. Anonymous
// requests remain builtin-only; authenticated requests are scoped to the user.
func (h *Handler) Thumbnail(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid diagram id"})
		return
	}

	userID, ok := middleware.GetUserID(c)
	if !ok {
		userID = uuid.Nil
	}

	key, err := h.service.ThumbnailRef(userID, id)
	if err != nil {
		// Not rendered yet / render failed / no such diagram — 404 lets the
		// frontend fall back to client-side rendering.
		c.Status(http.StatusNotFound)
		return
	}
	store := h.service.thumbStore
	if store == nil {
		c.Status(http.StatusNotFound)
		return
	}
	cacheControl := "public, max-age=604800"
	if userID != uuid.Nil {
		cacheControl = "private, max-age=604800"
	}

	ctx := c.Request.Context()

	// Conditional request: serve 304 when the client's cached copy matches.
	if info, statErr := store.Stat(ctx, key); statErr == nil && info.ETag != "" {
		etag := `"` + info.ETag + `"`
		c.Header("ETag", etag)
		if c.GetHeader("If-None-Match") == etag {
			c.Header("Cache-Control", cacheControl)
			c.Status(http.StatusNotModified)
			return
		}
	}

	obj, err := store.Download(ctx, key)
	if err != nil {
		c.Status(http.StatusNotFound)
		return
	}
	defer obj.Close()

	c.Header("Content-Type", "image/svg+xml")
	c.Header("Cache-Control", cacheControl)
	c.Header("X-Content-Type-Options", "nosniff")
	// Defense in depth for the direct-navigation case: block scripts and
	// external fetches, allow the inline styles diagram SVGs rely on.
	c.Header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'")
	if _, err := io.Copy(c.Writer, obj); err != nil {
		// Header already sent; nothing actionable beyond aborting the stream.
		return
	}
}

// List implements GET /diagrams.
//
// Query params: q, engine, source_kind, tags (comma-separated), page, page_size,
// scope ("public" = published+builtin only, for the read-only library page).
func (h *Handler) List(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "30"))

	filter := ListFilter{
		Engine:     c.Query("engine"),
		Query:      c.Query("q"),
		SourceKind: c.Query("source_kind"),
		Scope:      c.Query("scope"),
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

	rows, total, err := h.service.List(userID, filter)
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
		if errors.Is(err, ErrInvalidJSONPayload) {
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid JSON payload"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to create diagram"})
		return
	}
	c.JSON(http.StatusCreated, ToDiagramResponse(row))
}

// Get implements GET /diagrams/:id.
func (h *Handler) Get(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid diagram id"})
		return
	}

	row, err := h.service.Get(userID, id)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to fetch diagram"})
		return
	}
	// can_edit lets the read-only public /diagram-sets/[id] page hide save/edit
	// affordances for non-owners (the version timeline is already owner-gated).
	resp := ToDiagramResponse(row)
	resp.CanEdit = CanEditDiagram(row, userID)
	c.JSON(http.StatusOK, resp)
}

// Update implements PATCH /diagrams/:id.
func (h *Handler) Update(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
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

	row, err := h.service.Update(userID, id, req)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram not found"})
			return
		}
		if errors.Is(err, ErrBuiltinReadOnly) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: err.Error()})
			return
		}
		if errors.Is(err, ErrInvalidJSONPayload) {
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid JSON payload"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to update diagram"})
		return
	}
	c.JSON(http.StatusOK, ToDiagramResponse(row))
}

// Delete implements DELETE /diagrams/:id.
func (h *Handler) Delete(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid diagram id"})
		return
	}

	if err := h.service.Delete(userID, id); err != nil {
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

// Publish implements POST /diagrams/:id/publish.
func (h *Handler) Publish(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid diagram id"})
		return
	}

	var req PublishDiagramSetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
		return
	}
	if req.ExpectedVersionNo == nil || *req.ExpectedVersionNo < 0 {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "expected_version_no is required"})
		return
	}

	row, err := h.service.Publish(userID, id, *req.ExpectedVersionNo)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram not found"})
			return
		}
		if errors.Is(err, ErrBuiltinReadOnly) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: err.Error()})
			return
		}
		if errors.Is(err, ErrVersionConflict) {
			c.JSON(http.StatusConflict, ErrorResponse{Error: err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to publish diagram"})
		return
	}
	c.JSON(http.StatusOK, ToDiagramResponse(row))
}

// Unpublish implements POST /diagrams/:id/unpublish.
func (h *Handler) Unpublish(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid diagram id"})
		return
	}

	row, err := h.service.Unpublish(userID, id)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram not found"})
			return
		}
		if errors.Is(err, ErrBuiltinReadOnly) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to unpublish diagram"})
		return
	}
	c.JSON(http.StatusOK, ToDiagramResponse(row))
}

// Reindex implements POST /diagrams/:id/reindex.
//
// P1-β returns a placeholder JobID. P1-γ will queue a real diagramset-index
// job consumed by the background indexer.
func (h *Handler) Reindex(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid diagram id"})
		return
	}

	jobID, err := h.service.EnqueueReindex(userID, id)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram not found"})
			return
		}
		if errors.Is(err, ErrBuiltinReadOnly) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to enqueue reindex"})
		return
	}
	c.JSON(http.StatusAccepted, ReindexResponse{JobID: jobID, Status: "queued"})
}

// Fork implements POST /diagrams/:id/fork.
//
// 对一个公开（builtin 或 published）diagram，在调用者名下生成私有 fork 副本。
// 非公开或不存在的 diagram 返回 404；fork 成功返回 200 和新副本的完整响应。
//
// TODO(market): codeset/skill/范式 fork 留 TODO，当前仅支持 diagram。
func (h *Handler) Fork(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	srcID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid diagram id"})
		return
	}

	newDiagram, err := h.service.Fork(userID, srcID)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram not found or not public"})
			return
		}
		if errors.Is(err, ErrForkAlreadyExists) {
			c.JSON(http.StatusConflict, ErrorResponse{Error: err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to fork diagram"})
		return
	}
	c.JSON(http.StatusOK, ToDiagramResponse(newDiagram))
}

// Search implements POST /diagrams/search.
func (h *Handler) Search(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	var req SearchDiagramSetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
		return
	}

	matches, err := h.service.Search(userID, req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to search diagrams"})
		return
	}
	c.JSON(http.StatusOK, SearchDiagramSetsResponse{Matches: matches})
}
