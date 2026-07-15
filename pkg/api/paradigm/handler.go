package paradigm

import (
	"errors"
	"io"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler binds the paradigm service to the authenticated API route tree.
type Handler struct {
	service *Service
}

func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// RegisterRoutes installs the owner-scoped paradigm routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	g := rg.Group("/paradigms")
	g.Use(authMiddleware)
	{
		g.GET("", h.ListParadigms)
		g.POST("", h.CreateParadigm)
		g.POST("/draft", h.CreateDraft)
		g.POST("/fuse/draft", h.CreateFusionDraft)
		g.GET("/by-asset", h.ListParadigmsByAsset)
		g.GET("/:id", h.GetParadigm)
		g.PATCH("/:id", h.UpdateParadigm)
		g.DELETE("/:id", h.DeleteParadigm)
		g.GET("/:id/versions", h.ListVersions)
		g.POST("/:id/versions", h.FreezeVersion)
		g.GET("/:id/links", h.ListLinksByParadigm)
		g.POST("/:id/links", h.CreateLink)
		g.DELETE("/:id/links/:linkId", h.DeleteLink)
	}
}

func (h *Handler) CreateDraft(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	var req CreateParadigmDraftRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	response, err := h.service.CreateDraft(c.Request.Context(), userID, req)
	if err != nil {
		h.writeServiceError(c, err, "Failed to create paradigm draft")
		return
	}
	c.JSON(http.StatusOK, response)
}

func (h *Handler) CreateFusionDraft(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	var req CreateFusionDraftRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	response, err := h.service.CreateFusionDraft(c.Request.Context(), userID, req)
	if err != nil {
		h.writeServiceError(c, err, "Failed to create fusion paradigm draft")
		return
	}
	c.JSON(http.StatusOK, response)
}

func (h *Handler) ListParadigms(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	rows, err := h.service.ListParadigms(c.Request.Context(), userID, ParadigmListFilter{
		TargetKind: models.ParadigmTargetKind(c.Query("target_kind")),
		Origin:     models.ParadigmOrigin(c.Query("origin")),
	})
	if err != nil {
		h.writeServiceError(c, err, "Failed to list paradigms")
		return
	}
	items := toParadigmResponses(rows)
	c.JSON(http.StatusOK, ListParadigmsResponse{Paradigms: items, Total: len(items)})
}

func (h *Handler) CreateParadigm(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	var req CreateParadigmRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	row, err := h.service.CreateParadigm(c.Request.Context(), userID, req)
	if err != nil {
		h.writeServiceError(c, err, "Failed to create paradigm")
		return
	}
	c.JSON(http.StatusCreated, toParadigmResponse(row))
}

func (h *Handler) GetParadigm(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	paradigmID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	row, err := h.service.GetParadigm(c.Request.Context(), userID, paradigmID)
	if err != nil {
		h.writeServiceError(c, err, "Failed to get paradigm")
		return
	}
	c.JSON(http.StatusOK, toParadigmResponse(row))
}

func (h *Handler) UpdateParadigm(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	paradigmID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	var req UpdateParadigmRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	row, err := h.service.UpdateParadigm(c.Request.Context(), userID, paradigmID, req)
	if err != nil {
		h.writeServiceError(c, err, "Failed to update paradigm")
		return
	}
	c.JSON(http.StatusOK, toParadigmResponse(row))
}

func (h *Handler) DeleteParadigm(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	paradigmID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	if err := h.service.DeleteParadigm(c.Request.Context(), userID, paradigmID); err != nil {
		h.writeServiceError(c, err, "Failed to delete paradigm")
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) FreezeVersion(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	paradigmID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	var req FreezeVersionRequest
	if err := c.ShouldBindJSON(&req); err != nil && !errors.Is(err, io.EOF) {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	row, err := h.service.FreezeVersion(c.Request.Context(), userID, paradigmID, req)
	if err != nil {
		h.writeServiceError(c, err, "Failed to freeze paradigm version")
		return
	}
	c.JSON(http.StatusCreated, toParadigmVersionResponse(row))
}

func (h *Handler) ListVersions(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	paradigmID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	rows, err := h.service.ListVersions(c.Request.Context(), userID, paradigmID)
	if err != nil {
		h.writeServiceError(c, err, "Failed to list paradigm versions")
		return
	}
	items := toParadigmVersionResponses(rows)
	c.JSON(http.StatusOK, ListParadigmVersionsResponse{Versions: items, Total: len(items)})
}

func (h *Handler) CreateLink(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	paradigmID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	var req CreateLinkRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	row, err := h.service.CreateLink(c.Request.Context(), userID, paradigmID, req)
	if err != nil {
		h.writeServiceError(c, err, "Failed to create paradigm asset link")
		return
	}
	c.JSON(http.StatusCreated, toParadigmAssetLinkResponse(row))
}

func (h *Handler) DeleteLink(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	paradigmID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	linkID, ok := parseIDParam(c, "linkId", "Invalid paradigm link ID")
	if !ok {
		return
	}
	if err := h.service.DeleteLink(c.Request.Context(), userID, paradigmID, linkID); err != nil {
		h.writeServiceError(c, err, "Failed to delete paradigm asset link")
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) ListLinksByParadigm(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	paradigmID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	rows, err := h.service.ListLinksByParadigm(c.Request.Context(), userID, paradigmID)
	if err != nil {
		h.writeServiceError(c, err, "Failed to list paradigm asset links")
		return
	}
	items := toParadigmAssetLinkResponses(rows)
	c.JSON(http.StatusOK, ListParadigmLinksResponse{Links: items, Total: len(items)})
}

func (h *Handler) ListParadigmsByAsset(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	assetID, err := uuid.Parse(c.Query("asset_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid asset ID"})
		return
	}
	rows, extractionJob, err := h.service.ListParadigmsByAsset(
		c.Request.Context(),
		userID,
		models.ParadigmAssetKind(c.Query("asset_kind")),
		assetID,
	)
	if err != nil {
		h.writeServiceError(c, err, "Failed to list paradigms by asset")
		return
	}
	items := toParadigmResponses(rows)
	c.JSON(http.StatusOK, ListParadigmsByAssetResponse{
		Paradigms:  items,
		Total:      len(items),
		Extraction: toParadigmExtractionResponse(extractionJob),
	})
}

func parseIDParam(c *gin.Context, name, message string) (uuid.UUID, bool) {
	id, err := uuid.Parse(c.Param(name))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: message})
		return uuid.Nil, false
	}
	return id, true
}

func (h *Handler) writeServiceError(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrInvalidRequest):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request", Details: err.Error()})
	case errors.Is(err, ErrDraftLLMUnavailable):
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Paradigm draft LLM is not configured"})
	case errors.Is(err, ErrParadigmNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Paradigm not found"})
	case errors.Is(err, ErrAssetNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Asset not found"})
	case errors.Is(err, ErrLinkNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Paradigm asset link not found"})
	case errors.Is(err, ErrLinkAlreadyExists):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "Paradigm asset link already exists"})
	default:
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: fallback, Details: err.Error()})
	}
}
