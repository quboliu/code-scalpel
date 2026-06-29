package studio

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler binds Studio service methods to gin routes.
type Handler struct {
	service     *Service
	editService *EditService
}

// NewHandler creates a Studio handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// WithEditService attaches the AI-edit / capabilities service, enabling the
// POST /studio/edit and GET /studio/capabilities routes.
func (h *Handler) WithEditService(editService *EditService) *Handler {
	h.editService = editService
	return h
}

// RegisterRoutes installs /studio routes under the given group.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	g := rg.Group("/studio")
	g.Use(authMiddleware)
	{
		g.GET("/assets", h.ListAssets)
		if h.editService != nil {
			g.POST("/edit", h.Edit)
			g.GET("/capabilities", h.Capabilities)
		}
	}
}

// ListAssets handles GET /studio/assets.
func (h *Handler) ListAssets(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	assetType, ok := parseAssetType(c.DefaultQuery("type", string(AssetTypeAll)))
	if !ok {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid type"})
		return
	}
	status, ok := parseAssetStatus(c.DefaultQuery("status", string(AssetStatusAll)))
	if !ok {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid status"})
		return
	}

	var labelID uuid.UUID
	if raw := strings.TrimSpace(c.Query("label")); raw != "" {
		parsed, perr := uuid.Parse(raw)
		if perr != nil {
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid label"})
			return
		}
		labelID = parsed
	}

	result, err := h.service.ListAssets(userID, ListAssetsFilter{
		Type:     assetType,
		Status:   status,
		Query:    c.Query("q"),
		LabelID:  labelID,
		Page:     parsePositiveQueryInt(c.Query("page"), 1),
		PageSize: parsePositiveQueryInt(c.Query("page_size"), 30),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list studio assets"})
		return
	}

	items := make([]AssetResponse, len(result.Items))
	for i := range result.Items {
		items[i] = toAssetResponse(result.Items[i])
	}
	c.JSON(http.StatusOK, ListAssetsResponse{
		Items:    items,
		Total:    result.Total,
		Page:     result.Page,
		PageSize: result.PageSize,
	})
}

func parseAssetType(raw string) (AssetType, bool) {
	switch AssetType(strings.TrimSpace(raw)) {
	case "", AssetTypeAll:
		return AssetTypeAll, true
	case AssetTypeDiagram:
		return AssetTypeDiagram, true
	case AssetTypeDoc:
		return AssetTypeDoc, true
	default:
		return "", false
	}
}

func parseAssetStatus(raw string) (AssetStatus, bool) {
	switch AssetStatus(strings.TrimSpace(raw)) {
	case "", AssetStatusAll:
		return AssetStatusAll, true
	case AssetStatusDraft:
		return AssetStatusDraft, true
	case AssetStatusPublished:
		return AssetStatusPublished, true
	default:
		return "", false
	}
}

func parsePositiveQueryInt(raw string, fallback int) int {
	value, err := strconv.Atoi(strings.TrimSpace(raw))
	if err != nil || value < 1 {
		return fallback
	}
	return value
}
