package generation

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

// Handler handles generation run HTTP requests.
type Handler struct {
	service *Service
}

// NewHandler creates a new generation handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// CreateRun handles generation run creation.
func (h *Handler) CreateRun(c *gin.Context) {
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

	var req CreateGenerationRunRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{
			Error:   "Invalid request body",
			Details: err.Error(),
		})
		return
	}

	run, err := h.service.CreateRun(projectID, userID, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrGenerationProjectNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
		case errors.Is(err, ErrGenerationNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		case errors.Is(err, ErrGenerationDiagramSetNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram set not found"})
		case errors.Is(err, ErrGenerationDiagramSetVersionNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram set version not found"})
		case errors.Is(err, ErrGenerationDiagramSetVersionMismatch):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Diagram set version does not belong to the selected diagram set"})
		case errors.Is(err, ErrGenerationReferenceDocumentNotFound):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "One or more reference documents could not be resolved"})
		case errors.Is(err, ErrGenerationSourceJobNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Source analysis job not found"})
		case errors.Is(err, ErrGenerationSourceJobNotSuccessful):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "Source analysis job must be successful before generation can start"})
		case errors.Is(err, ErrGenerationSourceJobRequired):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "A successful analysis job is required before creating a generation run"})
		case errors.Is(err, ErrGenerationSourceFingerprintMissing):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "Selected source analysis job does not contain a source fingerprint"})
		case errors.Is(err, ErrGenerationUnsupportedProvider):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Unsupported generation provider"})
		case errors.Is(err, ErrGenerationProviderNotConfigured):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "Generation provider is not configured"})
		case errors.Is(err, ErrInvalidJSONPayload):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid JSON payload in request_config"})
		case errors.Is(err, paradigmreference.ErrInvalidReference):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid paradigm reference"})
		case errors.Is(err, paradigmreference.ErrReferenceNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Paradigm reference not found"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to create generation run"})
		}
		return
	}

	c.JSON(http.StatusCreated, ToGenerationRunResponse(run))
}

// ListRuns handles project-scoped generation run listing.
func (h *Handler) ListRuns(c *gin.Context) {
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

	runs, err := h.service.ListRuns(projectID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrGenerationProjectNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
		case errors.Is(err, ErrGenerationNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list generation runs"})
		}
		return
	}

	responses := make([]GenerationRunResponse, len(runs))
	for i := range runs {
		responses[i] = ToGenerationRunResponse(&runs[i])
	}

	c.JSON(http.StatusOK, GenerationRunListResponse{
		Runs:  responses,
		Total: int64(len(responses)),
	})
}

// GetRun handles generation run detail retrieval.
func (h *Handler) GetRun(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	runID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid generation run ID"})
		return
	}

	run, err := h.service.GetRun(runID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrGenerationRunNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Generation run not found"})
		case errors.Is(err, ErrGenerationNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get generation run"})
		}
		return
	}

	c.JSON(http.StatusOK, ToGenerationRunResponse(run))
}

// CancelRun handles generation run cancellation.
func (h *Handler) CancelRun(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	runID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid generation run ID"})
		return
	}

	run, err := h.service.CancelRun(runID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrGenerationRunNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Generation run not found"})
		case errors.Is(err, ErrGenerationNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		case errors.Is(err, ErrGenerationRunNotCancellable):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "Generation run can only be canceled while pending or running"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to cancel generation run"})
		}
		return
	}

	c.JSON(http.StatusOK, ToGenerationRunResponse(run))
}

// RetryRun handles generation run retry.
func (h *Handler) RetryRun(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	runID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid generation run ID"})
		return
	}

	run, err := h.service.RetryRun(runID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrGenerationRunNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Generation run not found"})
		case errors.Is(err, ErrGenerationNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		case errors.Is(err, ErrGenerationRunNotRetryable):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "Generation run can only be retried after it reaches a terminal state"})
		case errors.Is(err, ErrGenerationDiagramSetNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram set not found"})
		case errors.Is(err, ErrGenerationDiagramSetVersionNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram set version not found"})
		case errors.Is(err, ErrGenerationDiagramSetVersionMismatch):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "Diagram set version no longer belongs to the source diagram set"})
		case errors.Is(err, ErrGenerationSourceJobNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Source analysis job not found"})
		case errors.Is(err, ErrGenerationSourceJobNotSuccessful):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "Source analysis job must still be successful before retrying"})
		case errors.Is(err, ErrGenerationSourceJobRequired):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "A successful source analysis job is required before retrying"})
		case errors.Is(err, ErrGenerationSourceFingerprintMissing):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "Selected source analysis job does not contain a source fingerprint"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to retry generation run"})
		}
		return
	}

	c.JSON(http.StatusCreated, ToGenerationRunResponse(run))
}

// RegisterRoutes registers generation routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	generation := rg.Group("/generation")
	generation.Use(authMiddleware)
	{
		generation.GET("/runs/:id", h.GetRun)
		generation.POST("/runs/:id/cancel", h.CancelRun)
		generation.POST("/runs/:id/retry", h.RetryRun)
	}

	projects := rg.Group("/projects")
	projects.Use(authMiddleware)
	{
		projects.POST("/:id/generation/runs", h.CreateRun)
		projects.GET("/:id/generation/runs", h.ListRuns)
	}
}
