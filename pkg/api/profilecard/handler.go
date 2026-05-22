package profilecard

import (
	"errors"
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
	routes := rg.Group("/projects/:id/space/profile-card")
	routes.Use(authMiddleware)
	routes.POST("/regenerate", h.Regenerate)
	routes.POST("/cancel", h.Cancel)
}

func (h *Handler) Regenerate(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	var req RegenerateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		req.Force = true
	}
	if !req.Force {
		req.Force = true
	}
	resp, err := h.service.Trigger(c.Request.Context(), projectID, userID, TriggerOptions{
		Force:       req.Force,
		Manual:      true,
		TriggerKind: "manual",
		Languages:   []string{"zh", "en"},
	})
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusAccepted, resp)
}

func (h *Handler) Cancel(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	var req CancelRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request", Details: err.Error()})
		return
	}
	jobID, err := uuid.Parse(req.ProfileJobID)
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid profile job ID"})
		return
	}
	if err := h.service.Cancel(c.Request.Context(), projectID, userID, jobID); err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "cancelled"})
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

func (h *Handler) handleError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrForbidden):
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "Forbidden"})
	case errors.Is(err, ErrNoSuccessfulAnalysis):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "No successful analysis job is available"})
	case errors.Is(err, ErrUnavailable):
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Profile card generator is unavailable"})
	case errors.Is(err, ErrNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Not found"})
	case errors.Is(err, ErrActiveJob):
		c.JSON(http.StatusAccepted, ErrorResponse{Error: "Profile card generation is already running"})
	default:
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to process profile card request", Details: err.Error()})
	}
}
