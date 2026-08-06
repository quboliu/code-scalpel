package job

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles job HTTP requests.
type Handler struct {
	service *Service
}

// NewHandler creates a new job handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// Create handles job creation (triggering analysis).
// @Summary Trigger analysis
// @Description Create a new analysis job for a project
// @Tags jobs
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param id path string true "Project ID"
// @Param request body CreateJobRequest true "Job details"
// @Success 201 {object} JobResponse
// @Failure 400 {object} ErrorResponse
// @Failure 401 {object} ErrorResponse
// @Failure 403 {object} ErrorResponse
// @Failure 409 {object} ActiveJobConflictResponse
// @Failure 409 {object} SourceUnchangedConflictResponse
// @Failure 404 {object} ErrorResponse
// @Router /api/v1/projects/{id}/analyze [post]
func (h *Handler) Create(c *gin.Context) {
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

	var req CreateJobRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{
			Error:   "Invalid request body",
			Details: err.Error(),
		})
		return
	}

	job, err := h.service.Create(projectID, userID, req)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		var conflictErr *ActiveJobConflictError
		if errors.As(err, &conflictErr) {
			c.JSON(http.StatusConflict, ActiveJobConflictResponse{
				Error:       "Active analysis job already exists for this project and language",
				ExistingJob: ToResponse(&conflictErr.ExistingJob),
			})
			return
		}
		var unchangedErr *SourceUnchangedError
		if errors.As(err, &unchangedErr) {
			var lastJob *JobResponse
			if unchangedErr.LastSuccessful != nil {
				resp := ToResponse(unchangedErr.LastSuccessful)
				lastJob = &resp
			}
			c.JSON(http.StatusConflict, SourceUnchangedConflictResponse{
				Error:           "Source archive unchanged",
				ErrorCode:       "source_unchanged",
				Message:         "The uploaded source archive matches the last successful analysis. Confirm to run analysis again.",
				CurrentSourceID: unchangedErr.CurrentSourceID,
				LastSuccessful:  lastJob,
			})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to create job"})
		return
	}

	c.JSON(http.StatusCreated, ToResponse(job))
}

// Get handles retrieving a single job.
// @Summary Get job by ID
// @Description Get a specific job by its ID
// @Tags jobs
// @Produce json
// @Security BearerAuth
// @Param id path string true "Job ID"
// @Success 200 {object} JobResponse
// @Failure 401 {object} ErrorResponse
// @Failure 403 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Router /api/v1/jobs/{id} [get]
func (h *Handler) Get(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	jobID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid job ID"})
		return
	}

	job, err := h.service.GetByID(jobID, userID)
	if err != nil {
		if errors.Is(err, ErrJobNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Job not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get job"})
		return
	}

	c.JSON(http.StatusOK, ToResponse(job))
}

// ListByProject handles retrieving jobs for a project.
// @Summary List jobs for a project
// @Description Get all jobs for a specific project
// @Tags jobs
// @Produce json
// @Security BearerAuth
// @Param id path string true "Project ID"
// @Success 200 {object} JobListResponse
// @Failure 401 {object} ErrorResponse
// @Failure 403 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Router /api/v1/projects/{id}/jobs [get]
func (h *Handler) ListByProject(c *gin.Context) {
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

	jobs, err := h.service.ListByProject(projectID, userID)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list jobs"})
		return
	}

	responses := make([]JobResponse, len(jobs))
	for i := range jobs {
		responses[i] = ToResponse(&jobs[i])
	}

	c.JSON(http.StatusOK, JobListResponse{
		Jobs:  responses,
		Total: int64(len(responses)),
	})
}

// RegisterRoutes registers job routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	// Job status query
	jobs := rg.Group("/jobs")
	jobs.Use(authMiddleware)
	{
		jobs.GET("/:id", h.Get)
	}
}

// RegisterProjectRoutes registers job routes under projects.
func (h *Handler) RegisterProjectRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	projects := rg.Group("/projects")
	projects.Use(authMiddleware)
	{
		projects.POST("/:id/analyze", h.Create)
		projects.GET("/:id/jobs", h.ListByProject)
	}
}
