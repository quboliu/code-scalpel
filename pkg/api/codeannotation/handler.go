package codeannotation

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

type Handler struct {
	service *Service
}

func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	routes := rg.Group("/projects/:id/code-annotations")
	routes.Use(authMiddleware)
	routes.GET("", h.List)
	routes.POST("", h.Create)
	routes.PATCH("/:annotationID", h.Update)
	routes.DELETE("/:annotationID", h.Delete)
}

func (h *Handler) List(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	items, err := h.service.List(c.Request.Context(), projectID, userID, c.Query("file_path"))
	if err != nil {
		h.handleError(c, err)
		return
	}
	out := make([]AnnotationResponse, 0, len(items))
	for i := range items {
		item := items[i]
		out = append(out, ToResponse(item))
	}
	c.JSON(http.StatusOK, ListResponse{Items: out, Total: len(out)})
}

func (h *Handler) Create(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	var req CreateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	annotation, err := h.service.Create(c.Request.Context(), projectID, userID, req)
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusCreated, ToResponse(*annotation))
}

func (h *Handler) Update(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	annotationID, ok := parseAnnotationID(c)
	if !ok {
		return
	}
	var req UpdateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	annotation, err := h.service.Update(c.Request.Context(), projectID, userID, annotationID, req)
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, ToResponse(*annotation))
}

func (h *Handler) Delete(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	annotationID, ok := parseAnnotationID(c)
	if !ok {
		return
	}
	if err := h.service.Delete(c.Request.Context(), projectID, userID, annotationID); err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

func parseProjectAndUser(c *gin.Context) (uuid.UUID, uuid.UUID, bool) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return uuid.Nil, uuid.Nil, false
	}
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return uuid.Nil, uuid.Nil, false
	}
	return projectID, userID, true
}

func parseAnnotationID(c *gin.Context) (uuid.UUID, bool) {
	annotationID, err := uuid.Parse(c.Param("annotationID"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid annotation ID"})
		return uuid.Nil, false
	}
	return annotationID, true
}

func (h *Handler) handleError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrProjectNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
	case errors.Is(err, ErrAnnotationNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Code annotation not found"})
	case errors.Is(err, ErrNotAuthorized):
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "Not authorized"})
	case errors.Is(err, ErrInvalidAnchor):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid code annotation anchor"})
	case errors.Is(err, ErrInvalidBody):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid code annotation body"})
	case errors.Is(err, ErrInvalidStatus):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid code annotation status"})
	case errors.Is(err, ErrInvalidSelectedHash):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid selected text hash"})
	default:
		slog.Error("codeannotation: unmapped error",
			"method", c.Request.Method, "path", c.Request.URL.Path, "error", err)
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Internal server error"})
	}
}
