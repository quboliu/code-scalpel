package doccreation

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles Workbench Doc creation HTTP requests.
type Handler struct {
	service *Service
}

// NewHandler creates a Doc Creation handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// RegisterRoutes registers /doc-creation aggregate routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	group := rg.Group("/doc-creation")
	group.Use(authMiddleware)
	{
		group.GET("/drafts", h.ListDrafts)
		group.POST("/drafts", h.CreateDraft)
		group.GET("/drafts/:id", h.GetDraft)
		group.PATCH("/drafts/:id", h.UpdateDraft)
		group.GET("/drafts/:id/revisions", h.ListDraftRevisions)
		group.GET("/drafts/:id/proposals", h.ListDraftProposals)
		group.POST("/drafts/:id/recover", h.RecoverDraft)
		group.POST("/drafts/:id/fork", h.ForkDraft)
		group.POST("/drafts/:id/publish", h.PublishDraft)
		group.POST("/drafts/:id/dlp-scan", h.ScanDraftDLP)
		group.POST("/drafts/:id/dlp-redact", h.RedactDraftDLP)
		group.POST("/drafts/:id/templates", h.CreateTemplateFromDraft)
		group.GET("/drafts/:id/collaborators", h.ListCollaborators)
		group.POST("/drafts/:id/collaborators", h.AddCollaborator)
		group.DELETE("/drafts/:id/collaborators/:userId", h.RemoveCollaborator)
		group.GET("/drafts/:id/comments", h.ListCommentThreads)
		group.POST("/drafts/:id/comments", h.CreateCommentThread)

		// Compatibility aliases kept for callers created before the draft API
		// naming was separated from document-collections documents.
		group.GET("/documents", h.ListDocuments)
		group.GET("/source-documents", h.ListSourceDocuments)
		group.POST("/documents", h.CreateDocument)
		group.GET("/documents/:id", h.GetDocument)
		group.PATCH("/documents/:id", h.UpdateDocument)
		group.GET("/documents/:id/revisions", h.ListRevisions)
		group.GET("/documents/:id/proposals", h.ListProposals)

		group.POST("/plans", h.CreatePlan)
		group.GET("/plans/:id", h.GetPlan)
		group.PATCH("/plans/:id", h.UpdatePlan)
		group.POST("/plans/:id/confirm", h.ConfirmPlan)
		group.POST("/plans/:id/generate", h.GeneratePlan)
		group.POST("/plans/:id/web-search", h.RunPlanWebSearch)
		group.POST("/plans/:id/discover-projects", h.DiscoverPlanProjects)

		group.GET("/presets", h.ListPresets)
		group.POST("/presets", h.CreatePreset)
		group.POST("/presets/:id/use", h.UsePreset)
		group.DELETE("/presets/:id", h.DeletePreset)

		group.GET("/proposals/:id/trace", h.GetProposalTrace)
		group.POST("/proposals/:id/diagrams", h.SaveProposalDiagramAsset)
		group.POST("/proposals/:id/apply", h.ApplyProposal)
		group.POST("/proposals/:id/reject", h.RejectProposal)
		group.GET("/web-snapshots/:id", h.GetWebSnapshot)

		group.GET("/templates", h.ListTemplates)
		group.GET("/paradigms", h.ListParadigms)
		group.POST("/paradigms", h.CreateParadigm)
		group.GET("/paradigms/:id", h.GetParadigm)
		group.GET("/paradigms/:id/documents", h.ListParadigmDocuments)
		group.POST("/paradigms/:id/versions", h.CreateParadigmVersion)
		group.POST("/paradigms/:id/default-version", h.SetParadigmDefaultVersion)
		group.POST("/paradigms/:id/publish", h.PublishParadigm)
		group.POST("/paradigms/:id/unpublish", h.UnpublishParadigm)
		group.POST("/paradigms/:id/archive", h.ArchiveParadigm)
		group.POST("/paradigm-turn", h.ParadigmTurn)
		group.POST("/distill", h.DistillParadigm)
		group.POST("/comments/:id/replies", h.ReplyCommentThread)
		group.POST("/comments/:id/resolve", h.ResolveCommentThread)
	}
}

// ListSourceDocuments handles GET /doc-creation/source-documents.
func (h *Handler) ListSourceDocuments(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	docs, total, err := h.service.ListSourceDocuments(userID)
	if err != nil {
		writeServiceError(c, err, "Failed to list doc creation source documents")
		return
	}
	c.JSON(http.StatusOK, ListSourceDocumentsResponse{Documents: docs, Total: total})
}

// CreateTemplateFromDraft handles POST /doc-creation/drafts/:id/templates.
func (h *Handler) CreateTemplateFromDraft(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	var req CreateTemplateFromDraftRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	template, version, sanitized, removedMarkers, dlpRun, dlpFindings, err := h.service.CreateTemplateFromDraft(c.Request.Context(), userID, documentID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to create template from draft")
		return
	}
	c.JSON(http.StatusCreated, CreateTemplateFromDraftResponse{
		Template:        toDocumentTemplateResponse(template),
		TemplateVersion: toTemplateVersionResponse(version),
		Sanitized:       sanitized,
		RemovedMarkers:  removedMarkers,
		DLPScanRun:      toDLPScanRunResponse(dlpRun),
		DLPFindings:     toDLPFindingResponses(dlpFindings),
	})
}

// ListTemplates handles GET /doc-creation/templates.
// ListTemplates handles GET /doc-creation/templates.
// ?q= 可选：按范式名称模糊搜索（@writing_paradigm 候选浮层用，ADR 0015 §A.3）。
func (h *Handler) ListTemplates(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templates, total, err := h.service.ListTemplates(userID, c.Query("q"))
	if err != nil {
		writeServiceError(c, err, "Failed to list document templates")
		return
	}
	responses := make([]TemplateVersionResponse, len(templates))
	for i := range templates {
		responses[i] = toTemplateVersionResponse(templates[i])
	}
	c.JSON(http.StatusOK, ListTemplatesResponse{Templates: responses, Total: total})
}

func currentUserID(c *gin.Context) (uuid.UUID, bool) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return uuid.Nil, false
	}
	return userID, true
}

func parseIDParam(c *gin.Context, name, message string) (uuid.UUID, bool) {
	id, err := uuid.Parse(c.Param(name))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: message})
		return uuid.Nil, false
	}
	return id, true
}

func writeServiceError(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrInvalidRequest):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request", Details: err.Error()})
	case errors.Is(err, ErrForbidden):
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "Forbidden"})
	case errors.Is(err, ErrDocumentNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document not found"})
	case errors.Is(err, ErrPlanNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Plan not found"})
	case errors.Is(err, ErrPresetNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Preset not found"})
	case errors.Is(err, ErrProposalNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Proposal not found"})
	case errors.Is(err, ErrTemplateNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document template version not found"})
	case errors.Is(err, ErrDocumentTemplateNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document template not found"})
	case errors.Is(err, ErrDocumentTemplatePublishMissing):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Document template has no version to publish", Details: err.Error()})
	case errors.Is(err, ErrProjectNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Source project not found"})
	case errors.Is(err, ErrDiagramSetNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram set not found"})
	case errors.Is(err, ErrRevisionNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Revision not found"})
	case errors.Is(err, ErrProposalConflict):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "Proposal conflicts with the current document revision"})
	case errors.Is(err, ErrProposalFinalized):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "Proposal has already been finalized"})
	case errors.Is(err, ErrSpacePublishConflict):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "Space target already exists"})
	case errors.Is(err, ErrSpacePublishUnavailable):
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Space publisher is unavailable"})
	case errors.Is(err, ErrDiagramAssetUnavailable):
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Diagram asset publisher is unavailable"})
	case errors.Is(err, ErrDiagramBlockNotFound):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Diagram block not found"})
	case errors.Is(err, ErrWebSnapshotNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Web snapshot not found"})
	case errors.Is(err, ErrParadigmDistillLLMUnavailable):
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Paradigm distiller LLM is unavailable", Details: err.Error()})
	case errors.Is(err, ErrParadigmDistillLLMFailed):
		c.JSON(http.StatusBadGateway, ErrorResponse{Error: "Paradigm distiller LLM failed", Details: err.Error()})
	case errors.Is(err, ErrParadigmDistillInvalidOutput):
		c.JSON(http.StatusBadGateway, ErrorResponse{Error: "Paradigm distiller returned invalid output", Details: err.Error()})
	default:
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: fallback, Details: err.Error()})
	}
}
