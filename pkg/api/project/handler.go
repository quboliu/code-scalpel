package project

import (
	"errors"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles project HTTP requests.
type Handler struct {
	service *Service
}

// NewHandler creates a new project handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// Create handles project creation.
// @Summary Create a new project
// @Description Create a new code analysis project
// @Tags projects
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param request body CreateProjectRequest true "Project details"
// @Success 201 {object} ProjectResponse
// @Failure 400 {object} ErrorResponse
// @Failure 401 {object} ErrorResponse
// @Router /api/v1/projects [post]
func (h *Handler) Create(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	var req CreateProjectRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{
			Error:   "Invalid request body",
			Details: err.Error(),
		})
		return
	}

	project, err := h.service.CreateWithContext(c.Request.Context(), userID, req)
	if err != nil {
		if errors.Is(err, ErrSourceURLRequired) || errors.Is(err, ErrUnsupportedGitHubURL) {
			c.JSON(http.StatusBadRequest, ErrorResponse{
				Error:   "Invalid source URL",
				Details: err.Error(),
			})
			return
		}
		if errors.Is(err, ErrGitHubArchiveTooLarge) {
			c.JSON(http.StatusRequestEntityTooLarge, ErrorResponse{
				Error:   "GitHub archive is too large",
				Details: err.Error(),
			})
			return
		}
		if errors.Is(err, ErrSourceImportUnavailable) {
			c.JSON(http.StatusServiceUnavailable, ErrorResponse{
				Error: "Source import is unavailable",
			})
			return
		}
		var importErr *SourceImportError
		if errors.As(err, &importErr) {
			slog.Warn("Failed to import GitHub source archive", "error", err)
			c.JSON(http.StatusBadGateway, ErrorResponse{
				Error:   "Failed to import GitHub source archive",
				Details: importErr.Err.Error(),
			})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{
			Error: "Failed to create project",
		})
		return
	}

	c.JSON(http.StatusCreated, ToResponse(project))
}

// List handles retrieving user's projects.
// @Summary List projects
// @Description Get a list of projects for the current user
// @Tags projects
// @Produce json
// @Security BearerAuth
// @Param page query int false "Page number" default(1)
// @Param page_size query int false "Page size" default(20)
// @Param include_public query bool false "Include public projects" default(false)
// @Success 200 {object} ProjectListResponse
// @Failure 401 {object} ErrorResponse
// @Router /api/v1/projects [get]
func (h *Handler) List(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	includePublic := c.Query("include_public") == "true"
	// q：按名称模糊搜索（@codeset 候选浮层用，ADR 0015 §A.3）。
	// 之前前端早已传 q 但后端忽略；现按 owner-scope + q 过滤。
	q := c.Query("q")

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	minEntities, _ := strconv.Atoi(c.Query("min_entities"))
	maxEntities, _ := strconv.Atoi(c.Query("max_entities"))
	var hasTests *bool
	if raw := c.Query("has_tests"); raw != "" {
		v := raw == "true" || raw == "1"
		hasTests = &v
	}

	items, total, err := h.service.ListWithFilter(userID, ListProjectsQuery{
		Page:          page,
		PageSize:      pageSize,
		IncludePublic: includePublic,
		Q:             q,
		Language:      c.Query("language"),
		Visibility:    c.Query("visibility"),
		SourceType:    c.Query("source_type"),
		Status:        c.Query("status"),
		Framework:     c.Query("framework"),
		Host:          c.Query("host"),
		MinEntities:   minEntities,
		MaxEntities:   maxEntities,
		HasTests:      hasTests,
		Sort:          c.Query("sort"),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{
			Error: "Failed to list projects",
		})
		return
	}

	responses := make([]ProjectResponse, len(items))
	for i := range items {
		responses[i] = ToResponseWithMetadata(&items[i].Project, items[i].Metadata)
	}

	c.JSON(http.StatusOK, ProjectListResponse{
		Projects: responses,
		Total:    total,
		Page:     page,
		PageSize: pageSize,
	})
}

// Get handles retrieving a single project.
// @Summary Get project by ID
// @Description Get a specific project by its ID
// @Tags projects
// @Produce json
// @Security BearerAuth
// @Param id path string true "Project ID"
// @Success 200 {object} ProjectResponse
// @Failure 401 {object} ErrorResponse
// @Failure 403 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Router /api/v1/projects/{id} [get]
func (h *Handler) Get(c *gin.Context) {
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

	item, err := h.service.GetItemByID(projectID, userID)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get project"})
		return
	}

	c.JSON(http.StatusOK, ToResponseWithMetadata(&item.Project, item.Metadata))
}

// Update handles project updates.
// @Summary Update a project
// @Description Update a project's details
// @Tags projects
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param id path string true "Project ID"
// @Param request body UpdateProjectRequest true "Update details"
// @Success 200 {object} ProjectResponse
// @Failure 400 {object} ErrorResponse
// @Failure 401 {object} ErrorResponse
// @Failure 403 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Router /api/v1/projects/{id} [put]
func (h *Handler) Update(c *gin.Context) {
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

	var req UpdateProjectRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{
			Error:   "Invalid request body",
			Details: err.Error(),
		})
		return
	}

	project, err := h.service.Update(projectID, userID, req)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to update project"})
		return
	}

	c.JSON(http.StatusOK, ToResponse(project))
}

// Delete handles project deletion.
// @Summary Delete a project
// @Description Delete a project (soft delete)
// @Tags projects
// @Produce json
// @Security BearerAuth
// @Param id path string true "Project ID"
// @Success 204 "No Content"
// @Failure 401 {object} ErrorResponse
// @Failure 403 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Router /api/v1/projects/{id} [delete]
func (h *Handler) Delete(c *gin.Context) {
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

	err = h.service.Delete(projectID, userID)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to delete project"})
		return
	}

	c.Status(http.StatusNoContent)
}

// RegisterRoutes registers project routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	projects := rg.Group("/projects")
	projects.Use(authMiddleware)
	{
		projects.POST("", h.Create)
		projects.GET("", h.List)
		projects.GET("/:id", h.Get)
		projects.PUT("/:id", h.Update)
		projects.DELETE("/:id", h.Delete)
	}
}
