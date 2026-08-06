package label

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler binds label service methods to gin routes under /studio/labels.
type Handler struct {
	service *Service
}

// NewHandler creates a label handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// RegisterRoutes installs /studio/labels routes under the given group.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	g := rg.Group("/studio/labels")
	g.Use(authMiddleware)
	{
		g.GET("", h.List)
		g.POST("", h.Create)
		g.PATCH("/:id", h.Update)
		g.DELETE("/:id", h.Delete)
		g.POST("/:id/attach", h.Attach)
		g.POST("/:id/detach", h.Detach)
	}
}

// List handles GET /studio/labels.
func (h *Handler) List(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	labels, err := h.service.ListLabels(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list labels"})
		return
	}
	items := make([]LabelResponse, len(labels))
	for i := range labels {
		items[i] = toLabelResponse(labels[i])
	}
	c.JSON(http.StatusOK, ListLabelsResponse{Labels: items, Total: len(items)})
}

// Create handles POST /studio/labels.
func (h *Handler) Create(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	var req CreateLabelRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body"})
		return
	}
	label, err := h.service.CreateLabel(userID, req.Name, req.Color)
	if err != nil {
		h.writeServiceError(c, err)
		return
	}
	c.JSON(http.StatusCreated, toLabelResponseFromModel(label))
}

// Update handles PATCH /studio/labels/:id.
func (h *Handler) Update(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	labelID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid label ID"})
		return
	}
	var req UpdateLabelRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body"})
		return
	}
	label, err := h.service.UpdateLabel(userID, labelID, req.Name, req.Color)
	if err != nil {
		h.writeServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, toLabelResponseFromModel(label))
}

// Delete handles DELETE /studio/labels/:id.
func (h *Handler) Delete(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	labelID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid label ID"})
		return
	}
	if err := h.service.DeleteLabel(userID, labelID); err != nil {
		h.writeServiceError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

// Attach handles POST /studio/labels/:id/attach.
func (h *Handler) Attach(c *gin.Context) {
	h.membership(c, true)
}

// Detach handles POST /studio/labels/:id/detach.
func (h *Handler) Detach(c *gin.Context) {
	h.membership(c, false)
}

func (h *Handler) membership(c *gin.Context, attach bool) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	labelID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid label ID"})
		return
	}
	var req MembershipRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body"})
		return
	}
	assetID, err := uuid.Parse(req.AssetID)
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid asset ID"})
		return
	}
	if attach {
		err = h.service.Attach(userID, labelID, req.AssetType, assetID)
	} else {
		err = h.service.Detach(userID, labelID, req.AssetType, assetID)
	}
	if err != nil {
		h.writeServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

func (h *Handler) writeServiceError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrLabelNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Label not found"})
	case errors.Is(err, ErrAssetNotOwned):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Asset not found or not owned"})
	case errors.Is(err, ErrLabelConflict):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "Label name already exists"})
	case errors.Is(err, ErrInvalidName):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Label name is required"})
	case errors.Is(err, ErrInvalidAsset):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid asset type"})
	default:
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Internal error"})
	}
}
