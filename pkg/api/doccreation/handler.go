package doccreation

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	diagramsetapi "github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	doccollectionapi "github.com/quboliu/code-scalpel/backend/pkg/api/doccollection"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	spaceapi "github.com/quboliu/code-scalpel/backend/pkg/api/space"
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
		group.POST("/drafts/:id/templates", h.CreateTemplateFromDraft)
		group.GET("/drafts/:id/collaborators", h.ListCollaborators)
		group.POST("/drafts/:id/collaborators", h.AddCollaborator)
		group.DELETE("/drafts/:id/collaborators/:userId", h.RemoveCollaborator)

		// Compatibility aliases kept for callers created before the draft API
		// naming was separated from document-collections documents.
		group.GET("/documents", h.ListDocuments)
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

		group.GET("/presets", h.ListPresets)
		group.POST("/presets", h.CreatePreset)
		group.POST("/presets/:id/use", h.UsePreset)
		group.DELETE("/presets/:id", h.DeletePreset)

		group.GET("/proposals/:id/trace", h.GetProposalTrace)
		group.POST("/proposals/:id/diagrams", h.SaveProposalDiagramAsset)
		group.POST("/proposals/:id/apply", h.ApplyProposal)
		group.POST("/proposals/:id/reject", h.RejectProposal)

		group.GET("/templates", h.ListTemplates)
	}
}

// ListDrafts handles GET /doc-creation/drafts.
func (h *Handler) ListDrafts(c *gin.Context) {
	h.listDocuments(c, "drafts")
}

// ListDocuments handles the legacy GET /doc-creation/documents alias.
func (h *Handler) ListDocuments(c *gin.Context) {
	h.listDocuments(c, "documents")
}

func (h *Handler) listDocuments(c *gin.Context, responseKey string) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	docs, total, err := h.service.ListDocuments(userID)
	if err != nil {
		writeServiceError(c, err, "Failed to list doc creation documents")
		return
	}
	responses := make([]doccollectionapi.DocumentResponse, len(docs))
	for i := range docs {
		responses[i] = doccollectionapi.ToDocumentResponse(&docs[i])
	}
	c.JSON(http.StatusOK, gin.H{responseKey: responses, "total": total})
}

// CreateDraft handles POST /doc-creation/drafts.
func (h *Handler) CreateDraft(c *gin.Context) {
	h.CreateDocument(c)
}

// CreateDocument handles the legacy POST /doc-creation/documents alias.
func (h *Handler) CreateDocument(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	var req CreateDocumentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	doc, revision, err := h.service.CreateDocument(userID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to create doc creation document")
		return
	}
	c.JSON(http.StatusCreated, toDocumentResponse(doc, revision))
}

// GetDraft handles GET /doc-creation/drafts/:id.
func (h *Handler) GetDraft(c *gin.Context) {
	h.GetDocument(c)
}

// GetDocument handles the legacy GET /doc-creation/documents/:id alias.
func (h *Handler) GetDocument(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	doc, revision, err := h.service.GetDocument(userID, documentID)
	if err != nil {
		writeServiceError(c, err, "Failed to get doc creation document")
		return
	}
	c.JSON(http.StatusOK, toDocumentResponse(doc, revision))
}

// UpdateDraft handles PATCH /doc-creation/drafts/:id.
func (h *Handler) UpdateDraft(c *gin.Context) {
	h.UpdateDocument(c)
}

// UpdateDocument handles the legacy PATCH /doc-creation/documents/:id alias.
func (h *Handler) UpdateDocument(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	var req UpdateDocumentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	doc, revision, err := h.service.UpdateDocument(userID, documentID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to update doc creation document")
		return
	}
	c.JSON(http.StatusOK, toDocumentResponse(doc, revision))
}

// ListDraftRevisions handles GET /doc-creation/drafts/:id/revisions.
func (h *Handler) ListDraftRevisions(c *gin.Context) {
	h.ListRevisions(c)
}

// RecoverDraft handles POST /doc-creation/drafts/:id/recover.
func (h *Handler) RecoverDraft(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}

	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}

	var req RecoverDraftRevisionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	revisionID, err := uuid.Parse(req.RevisionID)
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid revision ID", Details: err.Error()})
		return
	}

	doc, revision, err := h.service.RestoreDraftToRevision(userID, documentID, revisionID)
	if err != nil {
		writeServiceError(c, err, "Failed to recover draft revision")
		return
	}
	c.JSON(http.StatusOK, toDocumentResponse(doc, revision))
}

// ForkDraft handles POST /doc-creation/drafts/:id/fork.
func (h *Handler) ForkDraft(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}

	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}

	var req ForkDraftFromRevisionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	revisionID, err := uuid.Parse(req.RevisionID)
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid revision ID", Details: err.Error()})
		return
	}

	doc, revision, err := h.service.ForkDraftFromRevision(userID, documentID, revisionID, req.Title)
	if err != nil {
		writeServiceError(c, err, "Failed to fork draft")
		return
	}
	c.JSON(http.StatusOK, toDocumentResponse(doc, revision))
}

// PublishDraft handles POST /doc-creation/drafts/:id/publish.
func (h *Handler) PublishDraft(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	var req PublishDraftRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	doc, revision, item, spaceRevision, err := h.service.PublishDraftToSpace(c.Request.Context(), userID, documentID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to publish draft to Space")
		return
	}
	c.JSON(http.StatusCreated, PublishDraftResponse{
		Document:      toDocumentResponse(doc, revision),
		Revision:      toRevisionResponse(revision),
		SpaceItem:     spaceapi.ToItemResponse(item),
		SpaceRevision: spaceapi.ToRevisionResponse(spaceRevision),
	})
}

func (h *Handler) ListCollaborators(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	collaborators, err := h.service.ListCollaborators(userID, documentID)
	if err != nil {
		writeServiceError(c, err, "Failed to list collaborators")
		return
	}
	responses := make([]DocumentCollaboratorResponse, len(collaborators))
	for i := range collaborators {
		responses[i] = toCollaboratorResponse(&collaborators[i])
	}
	c.JSON(http.StatusOK, ListCollaboratorsResponse{Collaborators: responses, Total: len(responses)})
}

func (h *Handler) AddCollaborator(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	var req UpsertCollaboratorRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	collaborator, err := h.service.AddCollaborator(userID, documentID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to add collaborator")
		return
	}
	c.JSON(http.StatusCreated, toCollaboratorResponse(collaborator))
}

func (h *Handler) RemoveCollaborator(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	collaboratorUserID, err := uuid.Parse(c.Param("userId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid collaborator user ID"})
		return
	}
	if err := h.service.RemoveCollaborator(userID, documentID, collaboratorUserID); err != nil {
		writeServiceError(c, err, "Failed to remove collaborator")
		return
	}
	c.Status(http.StatusNoContent)
}

// ListRevisions handles the legacy GET /doc-creation/documents/:id/revisions alias.
func (h *Handler) ListRevisions(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	revisions, total, err := h.service.ListRevisions(userID, documentID)
	if err != nil {
		writeServiceError(c, err, "Failed to list document revisions")
		return
	}
	responses := make([]DocumentRevisionResponse, len(revisions))
	for i := range revisions {
		responses[i] = toRevisionResponse(&revisions[i])
	}
	c.JSON(http.StatusOK, ListRevisionsResponse{Revisions: responses, Total: total})
}

// ListDraftProposals handles GET /doc-creation/drafts/:id/proposals.
func (h *Handler) ListDraftProposals(c *gin.Context) {
	h.ListProposals(c)
}

// ListProposals handles the legacy GET /doc-creation/documents/:id/proposals alias.
func (h *Handler) ListProposals(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	proposals, total, err := h.service.ListProposals(userID, documentID)
	if err != nil {
		writeServiceError(c, err, "Failed to list document proposals")
		return
	}
	responses := make([]DocumentChangeProposalResponse, len(proposals))
	for i := range proposals {
		responses[i] = toProposalResponse(&proposals[i])
	}
	c.JSON(http.StatusOK, ListProposalsResponse{Proposals: responses, Total: total})
}

// CreatePlan handles POST /doc-creation/plans.
func (h *Handler) CreatePlan(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	var req CreatePlanRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	plan, err := h.service.CreatePlan(userID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to create doc creation plan")
		return
	}
	c.JSON(http.StatusCreated, toPlanResponse(plan))
}

// GetPlan handles GET /doc-creation/plans/:id.
func (h *Handler) GetPlan(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	planID, ok := parseIDParam(c, "id", "Invalid plan ID")
	if !ok {
		return
	}
	plan, err := h.service.GetPlan(userID, planID)
	if err != nil {
		writeServiceError(c, err, "Failed to get doc creation plan")
		return
	}
	c.JSON(http.StatusOK, toPlanResponse(plan))
}

// UpdatePlan handles PATCH /doc-creation/plans/:id.
func (h *Handler) UpdatePlan(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	planID, ok := parseIDParam(c, "id", "Invalid plan ID")
	if !ok {
		return
	}
	var req UpdatePlanRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	plan, err := h.service.UpdatePlan(userID, planID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to update doc creation plan")
		return
	}
	c.JSON(http.StatusOK, toPlanResponse(plan))
}

// ConfirmPlan handles POST /doc-creation/plans/:id/confirm.
func (h *Handler) ConfirmPlan(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	planID, ok := parseIDParam(c, "id", "Invalid plan ID")
	if !ok {
		return
	}
	plan, err := h.service.ConfirmPlan(userID, planID)
	if err != nil {
		writeServiceError(c, err, "Failed to confirm doc creation plan")
		return
	}
	c.JSON(http.StatusOK, toPlanResponse(plan))
}

// GeneratePlan handles POST /doc-creation/plans/:id/generate.
func (h *Handler) GeneratePlan(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	planID, ok := parseIDParam(c, "id", "Invalid plan ID")
	if !ok {
		return
	}
	plan, doc, revision, proposal, err := h.service.GeneratePlan(c.Request.Context(), userID, planID)
	if err != nil {
		writeServiceError(c, err, "Failed to generate document proposal")
		return
	}
	c.JSON(http.StatusCreated, GeneratePlanResponse{
		Plan:     toPlanResponse(plan),
		Document: toDocumentResponse(doc, revision),
		Proposal: toProposalResponse(proposal),
	})
}

func (h *Handler) ListPresets(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	presets, total, err := h.service.ListPresets(userID)
	if err != nil {
		writeServiceError(c, err, "Failed to list doc creation presets")
		return
	}
	responses := make([]DocCreationPresetResponse, len(presets))
	for i := range presets {
		responses[i] = toPresetResponse(&presets[i])
	}
	c.JSON(http.StatusOK, ListPresetsResponse{Presets: responses, Total: total})
}

func (h *Handler) CreatePreset(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	var req CreatePresetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	preset, err := h.service.CreatePreset(userID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to create doc creation preset")
		return
	}
	c.JSON(http.StatusCreated, toPresetResponse(preset))
}

func (h *Handler) UsePreset(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	presetID, ok := parseIDParam(c, "id", "Invalid preset ID")
	if !ok {
		return
	}
	var req UsePresetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	preset, plan, err := h.service.UsePreset(userID, presetID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to use doc creation preset")
		return
	}
	c.JSON(http.StatusCreated, UsePresetResponse{Preset: toPresetResponse(preset), Plan: toPlanResponse(plan)})
}

func (h *Handler) DeletePreset(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	presetID, ok := parseIDParam(c, "id", "Invalid preset ID")
	if !ok {
		return
	}
	if err := h.service.DeletePreset(userID, presetID); err != nil {
		writeServiceError(c, err, "Failed to delete doc creation preset")
		return
	}
	c.Status(http.StatusNoContent)
}

// GetProposalTrace handles GET /doc-creation/proposals/:id/trace.
func (h *Handler) GetProposalTrace(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	proposalID, ok := parseIDParam(c, "id", "Invalid proposal ID")
	if !ok {
		return
	}
	proposal, session, steps, err := h.service.GetProposalTrace(userID, proposalID)
	if err != nil {
		writeServiceError(c, err, "Failed to get document proposal trace")
		return
	}
	stepResponses := make([]DocCreationTraceStepResponse, len(steps))
	for i := range steps {
		stepResponses[i] = toTraceStepResponse(&steps[i])
	}
	c.JSON(http.StatusOK, ProposalTraceResponse{
		Proposal:     toProposalResponse(proposal),
		Session:      toTraceSessionResponse(session),
		Steps:        stepResponses,
		EvidenceRefs: rawOrDefault(proposal.EvidenceRefs, "[]"),
	})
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
	template, version, sanitized, removedMarkers, err := h.service.CreateTemplateFromDraft(userID, documentID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to create template from draft")
		return
	}
	c.JSON(http.StatusCreated, CreateTemplateFromDraftResponse{
		Template:        toDocumentTemplateResponse(template),
		TemplateVersion: toTemplateVersionResponse(version),
		Sanitized:       sanitized,
		RemovedMarkers:  removedMarkers,
	})
}

// ApplyProposal handles POST /doc-creation/proposals/:id/apply.
func (h *Handler) ApplyProposal(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	proposalID, ok := parseIDParam(c, "id", "Invalid proposal ID")
	if !ok {
		return
	}
	proposal, revision, doc, err := h.service.ApplyProposal(userID, proposalID)
	if err != nil {
		writeServiceError(c, err, "Failed to apply document proposal")
		return
	}
	c.JSON(http.StatusOK, ApplyProposalResponse{
		Proposal: toProposalResponse(proposal),
		Revision: toRevisionResponse(revision),
		Document: toDocumentResponse(doc, revision),
	})
}

// RejectProposal handles POST /doc-creation/proposals/:id/reject.
func (h *Handler) RejectProposal(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	proposalID, ok := parseIDParam(c, "id", "Invalid proposal ID")
	if !ok {
		return
	}
	proposal, err := h.service.RejectProposal(userID, proposalID)
	if err != nil {
		writeServiceError(c, err, "Failed to reject document proposal")
		return
	}
	c.JSON(http.StatusOK, toProposalResponse(proposal))
}

// ListTemplates handles GET /doc-creation/templates.
func (h *Handler) ListTemplates(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templates, total, err := h.service.ListTemplates(userID)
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

// SaveProposalDiagramAsset handles POST /doc-creation/proposals/:id/diagrams.
func (h *Handler) SaveProposalDiagramAsset(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	proposalID, ok := parseIDParam(c, "id", "Invalid proposal ID")
	if !ok {
		return
	}
	var req SaveProposalDiagramAssetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	proposal, diagram, version, block, err := h.service.SaveProposalDiagramAsset(userID, proposalID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to save proposal diagram asset")
		return
	}
	c.JSON(http.StatusCreated, SaveProposalDiagramAssetResponse{
		Proposal:          toProposalResponse(proposal),
		DiagramSet:        diagramsetapi.ToDiagramResponse(diagram),
		DiagramSetVersion: diagramsetapi.ToVersionResponse(*version),
		DiagramBlock: ProposalDiagramBlockResponse{
			Index:        block.Index,
			Title:        block.Title,
			Engine:       block.Engine,
			Source:       block.Source,
			DiagramSetID: block.DiagramSetID,
		},
	})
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
	default:
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: fallback, Details: err.Error()})
	}
}
