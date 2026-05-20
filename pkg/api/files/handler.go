package files

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles file browser HTTP requests.
type Handler struct {
	service *Service
}

// NewHandler creates a new file handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// RegisterRoutes registers the file routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	routes := rg.Group("")
	routes.Use(authMiddleware)
	routes.GET("/projects/:id/files/tree", h.GetTree)
	routes.GET("/projects/:id/files/content", h.GetContent)
}

// GetTree returns the file tree for a project.
func (h *Handler) GetTree(c *gin.Context) {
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

	resp, err := h.service.GetTree(c.Request.Context(), projectID, userID)
	if err != nil {
		h.handleError(c, err)
		return
	}

	c.JSON(http.StatusOK, resp)
}

// GetContent returns a file's content for a project.
func (h *Handler) GetContent(c *gin.Context) {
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

	path := c.Query("path")
	if path == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Missing path"})
		return
	}

	resp, err := h.service.GetContent(c.Request.Context(), projectID, userID, path)
	if err != nil {
		h.handleError(c, err)
		return
	}

	c.JSON(http.StatusOK, resp)
}

func (h *Handler) handleError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrProjectNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
	case errors.Is(err, ErrNotAuthorized):
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
	case errors.Is(err, ErrSourceNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Source archive not found"})
	case errors.Is(err, ErrUnsupportedSource):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Unsupported source type"})
	case errors.Is(err, ErrInvalidPath):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid path"})
	case errors.Is(err, ErrFileNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "File not found"})
	default:
		slog.Error("files: unmapped error",
			"method", c.Request.Method, "path", c.Request.URL.Path, "error", err)
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to fetch files"})
	}
}
