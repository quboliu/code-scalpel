package diagramset

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// RegisterVersionRoutes installs /diagrams/:id/versions* under the given group.
// The caller (Handler.RegisterRoutes) is responsible for attaching the auth
// middleware to the parent group.
func (h *Handler) RegisterVersionRoutes(g *gin.RouterGroup) {
	g.GET("/:id/versions", h.ListVersions)
	g.POST("/:id/versions", h.CreateVersion)
	g.GET("/:id/versions/:versionId", h.GetVersion)
}

// ListVersions GET /diagrams/:id/versions
func (h *Handler) ListVersions(c *gin.Context) {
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

	versions, err := h.service.ListVersions(userID, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) || errors.Is(err, ErrNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}

	items := make([]DiagramSetVersionResponse, 0, len(versions))
	for i := range versions {
		items = append(items, versionToResponse(versions[i]))
	}
	c.JSON(http.StatusOK, ListDiagramSetVersionsResponse{
		Versions: items,
		Total:    len(items),
	})
}

// CreateVersion POST /diagrams/:id/versions
func (h *Handler) CreateVersion(c *gin.Context) {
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

	var req CreateDiagramSetVersionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
		return
	}

	v, err := h.service.CreateVersion(userID, id, req)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) || errors.Is(err, ErrNotFound) {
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
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusCreated, versionToResponse(*v))
}

// GetVersion GET /diagrams/:id/versions/:versionId
func (h *Handler) GetVersion(c *gin.Context) {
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
	vid, err := uuid.Parse(c.Param("versionId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid version id"})
		return
	}

	v, err := h.service.GetVersion(userID, id, vid)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) || errors.Is(err, ErrNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Version not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, versionToResponse(*v))
}
