package graph

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles graph HTTP requests.
type Handler struct {
	service *Service
}

// NewHandler creates a new graph handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// GetProjectGraph handles retrieving graph data for a project.
// @Summary Get project graph
// @Description Get the knowledge graph data for a project
// @Tags graph
// @Produce json
// @Security BearerAuth
// @Param id path string true "Project ID"
// @Param max_nodes query int false "Maximum nodes to return" default(500)
// @Success 200 {object} GraphResponse
// @Failure 401 {object} ErrorResponse
// @Failure 403 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Router /api/v1/projects/{id}/graph [get]
func (h *Handler) GetProjectGraph(c *gin.Context) {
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

	maxNodes, _ := strconv.Atoi(c.DefaultQuery("max_nodes", "500"))
	if maxNodes < 1 || maxNodes > 5000 {
		maxNodes = 500
	}

	resp, err := h.service.GetProjectGraph(c.Request.Context(), projectID, userID, maxNodes)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get graph data"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// RegisterRoutes registers graph routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	projects := rg.Group("/projects")
	projects.Use(authMiddleware)
	{
		projects.GET("/:id/graph", h.GetProjectGraph)
	}
}
