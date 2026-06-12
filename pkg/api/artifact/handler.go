package artifact

import (
	"errors"
	"io"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	generationapi "github.com/quboliu/code-scalpel/backend/pkg/api/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles artifact HTTP routes.
type Handler struct {
	service *Service
}

// NewHandler creates a new artifact handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// ListArtifacts handles project-scoped artifact listing.
func (h *Handler) ListArtifacts(c *gin.Context) {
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

	if c.Query("view") == "runs" {
		h.listArtifactRuns(c, projectID, userID)
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	artifacts, total, err := h.service.ListArtifacts(projectID, userID, ListArtifactsFilter{
		Page:     page,
		PageSize: pageSize,
	})
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactProjectNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list artifacts"})
		}
		return
	}

	responses := make([]ArtifactResponse, len(artifacts))
	for i := range artifacts {
		responses[i] = ToArtifactResponse(&artifacts[i])
	}

	c.JSON(http.StatusOK, ArtifactListResponse{
		Artifacts: responses,
		Total:     total,
		Page:      page,
		PageSize:  pageSize,
	})
}

func (h *Handler) listArtifactRuns(c *gin.Context, projectID, userID uuid.UUID) {
	response, err := h.service.GetArtifactRuns(projectID, userID, c.Query("analysis_version"))
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactProjectNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list artifact runs"})
		}
		return
	}
	c.JSON(http.StatusOK, response)
}

func (h *Handler) GetProductStatus(c *gin.Context) {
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

	response, err := h.service.GetProductStatus(c.Request.Context(), projectID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactProjectNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get artifact status"})
		}
		return
	}
	c.JSON(http.StatusOK, response)
}

func (h *Handler) ListLexicon(c *gin.Context) {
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

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "50"))
	response, err := h.service.ListLexicon(projectID, userID, ListLexiconFilter{
		AnalysisVersion: c.Query("analysis_version"),
		EntryKind:       c.Query("entry_kind"),
		Scope:           c.Query("scope"),
		ScopeRef:        c.Query("scope_ref"),
		Domain:          c.Query("domain"),
		Query:           c.Query("q"),
		Page:            page,
		PageSize:        pageSize,
	})
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactProjectNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list lexicon"})
		}
		return
	}
	c.JSON(http.StatusOK, response)
}

// GetArtifact handles artifact detail retrieval.
func (h *Handler) GetArtifact(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	artifactID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid artifact ID"})
		return
	}

	artifact, err := h.service.GetArtifact(artifactID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Artifact not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get artifact"})
		}
		return
	}

	c.JSON(http.StatusOK, ToArtifactResponse(artifact))
}

// GetArtifactLineage handles ordered artifact lineage retrieval.
func (h *Handler) GetArtifactLineage(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	artifactID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid artifact ID"})
		return
	}

	artifacts, rootArtifactID, err := h.service.GetLineage(artifactID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Artifact not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get artifact lineage"})
		}
		return
	}

	responses := make([]ArtifactResponse, len(artifacts))
	for i := range artifacts {
		responses[i] = ToArtifactResponse(&artifacts[i])
	}

	c.JSON(http.StatusOK, ArtifactLineageResponse{
		SelectedArtifactID: artifactID.String(),
		RootArtifactID:     rootArtifactID.String(),
		Artifacts:          responses,
		Total:              len(responses),
	})
}

// GetArtifactContent handles artifact content retrieval.
func (h *Handler) GetArtifactContent(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	artifactID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid artifact ID"})
		return
	}

	artifact, err := h.service.GetArtifact(artifactID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Artifact not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get artifact content"})
		}
		return
	}

	storage := "inline"
	if artifact.ObjectKey != "" && artifact.InlineContent == "" {
		storage = "s3"
	}

	c.JSON(http.StatusOK, ArtifactContentResponse{
		ArtifactID:    artifact.ID.String(),
		Storage:       storage,
		InlineContent: artifact.InlineContent,
		ObjectKey:     artifact.ObjectKey,
	})
}

// DownloadArtifact handles artifact content download.
func (h *Handler) DownloadArtifact(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	artifactID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid artifact ID"})
		return
	}

	filename, contentType, body, err := h.service.DownloadArtifact(c.Request.Context(), artifactID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Artifact not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		case errors.Is(err, ErrArtifactContentMissing):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Artifact content unavailable"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to download artifact"})
		}
		return
	}

	c.Header("Content-Disposition", `attachment; filename="`+filename+`"`)
	c.Data(http.StatusOK, contentType, body)
}

// GetArtifactReport handles generation report retrieval.
func (h *Handler) GetArtifactReport(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	artifactID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid artifact ID"})
		return
	}

	report, err := h.service.GetArtifactReport(artifactID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Artifact not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get artifact report"})
		}
		return
	}

	c.JSON(http.StatusOK, report)
}

// DownloadArtifactReport handles generation report download.
func (h *Handler) DownloadArtifactReport(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	artifactID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid artifact ID"})
		return
	}

	filename, contentType, body, err := h.service.DownloadArtifactReport(artifactID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Artifact not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to download artifact report"})
		}
		return
	}

	c.Header("Content-Disposition", `attachment; filename="`+filename+`"`)
	c.Data(http.StatusOK, contentType, body)
}

// ListFeedback handles artifact feedback retrieval.
func (h *Handler) ListFeedback(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	artifactID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid artifact ID"})
		return
	}

	feedback, total, err := h.service.ListFeedback(artifactID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Artifact not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list artifact feedback"})
		}
		return
	}

	responses := make([]ArtifactFeedbackResponse, len(feedback))
	for i := range feedback {
		responses[i] = ToArtifactFeedbackResponse(&feedback[i])
	}
	c.JSON(http.StatusOK, ArtifactFeedbackListResponse{
		Feedback: responses,
		Total:    total,
	})
}

// CreateFeedback handles artifact feedback creation.
func (h *Handler) CreateFeedback(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	artifactID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid artifact ID"})
		return
	}

	var req CreateArtifactFeedbackRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	feedback, err := h.service.CreateFeedback(artifactID, userID, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Artifact not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		case errors.Is(err, ErrArtifactInvalidFeedback):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid artifact feedback"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to create artifact feedback"})
		}
		return
	}

	c.JSON(http.StatusCreated, ToArtifactFeedbackResponse(feedback))
}

// CreateRevision handles revision run creation from an artifact.
func (h *Handler) CreateRevision(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	artifactID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid artifact ID"})
		return
	}

	var req CreateArtifactRevisionRequest
	if err := c.ShouldBindJSON(&req); err != nil && !errors.Is(err, io.EOF) {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	run, err := h.service.CreateRevisionRun(artifactID, userID, req.Comment)
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactNotAuthorized), errors.Is(err, generationapi.ErrGenerationNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		case errors.Is(err, ErrArtifactNotFound), errors.Is(err, generationapi.ErrGenerationArtifactNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Artifact not found"})
		case errors.Is(err, generationapi.ErrGenerationDiagramSetNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram set not found"})
		case errors.Is(err, generationapi.ErrGenerationDiagramSetVersionNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram set version not found"})
		case errors.Is(err, generationapi.ErrGenerationSourceJobNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Source analysis job not found"})
		case errors.Is(err, generationapi.ErrGenerationSourceJobNotSuccessful):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "Source analysis job must still be successful before creating a revision"})
		case errors.Is(err, generationapi.ErrGenerationSourceJobRequired):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "A successful source analysis job is required before creating a revision"})
		case errors.Is(err, generationapi.ErrGenerationSourceFingerprintMissing):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "Selected source analysis job does not contain a source fingerprint"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to create artifact revision"})
		}
		return
	}

	c.JSON(http.StatusCreated, generationapi.ToGenerationRunResponse(run))
}

// RegisterRoutes registers artifact routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	artifacts := rg.Group("/artifacts")
	artifacts.Use(authMiddleware)
	{
		artifacts.GET("/:id", h.GetArtifact)
		artifacts.GET("/:id/lineage", h.GetArtifactLineage)
		artifacts.GET("/:id/content", h.GetArtifactContent)
		artifacts.GET("/:id/download", h.DownloadArtifact)
		artifacts.GET("/:id/report", h.GetArtifactReport)
		artifacts.GET("/:id/report/download", h.DownloadArtifactReport)
		artifacts.GET("/:id/feedback", h.ListFeedback)
		artifacts.POST("/:id/feedback", h.CreateFeedback)
		artifacts.POST("/:id/revisions", h.CreateRevision)
	}

	projects := rg.Group("/projects")
	projects.Use(authMiddleware)
	{
		projects.GET("/:id/artifacts", h.ListArtifacts)
		projects.GET("/:id/artifacts/status", h.GetProductStatus)
		projects.GET("/:id/lexicon", h.ListLexicon)
		// 手动重跑某一产物轨（task 202606121148）。track ∈ enrich|lexicon|profile|diagram。
		projects.POST("/:id/artifacts/tracks/:track/rerun", h.RerunArtifactTrack)
	}
}

// RerunArtifactTrack 手动重跑某一产物轨；owner 鉴权，冲突时返回 409。
func (h *Handler) RerunArtifactTrack(c *gin.Context) {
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
	resp, dispatched, err := h.service.RerunTrack(c.Request.Context(), projectID, userID, c.Param("track"))
	if err != nil {
		switch {
		case errors.Is(err, ErrRerunBadTrack):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Unknown artifact track"})
		case errors.Is(err, ErrRerunUnavailable):
			c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Artifact rerun is unavailable"})
		case errors.Is(err, ErrRerunNoAnalysis):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "No analysis version is available to rerun"})
		case errors.Is(err, ErrRerunInFlight):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "Artifact track is already running or queued"})
		case errors.Is(err, ErrArtifactProjectNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to rerun artifact track"})
		}
		return
	}
	c.JSON(http.StatusAccepted, gin.H{"dispatched": dispatched, "run": resp})
}
