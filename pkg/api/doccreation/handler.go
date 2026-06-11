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

// ListCommentThreads handles GET /doc-creation/drafts/:id/comments.
func (h *Handler) ListCommentThreads(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	threads, commentsByThread, err := h.service.ListCommentThreads(userID, documentID)
	if err != nil {
		writeServiceError(c, err, "Failed to list comments")
		return
	}
	responses := make([]DocumentCommentThreadResponse, len(threads))
	for i := range threads {
		responses[i] = toCommentThreadResponse(&threads[i], commentsByThread[threads[i].ID])
	}
	c.JSON(http.StatusOK, ListCommentThreadsResponse{Threads: responses, Total: len(responses)})
}

// CreateCommentThread handles POST /doc-creation/drafts/:id/comments.
func (h *Handler) CreateCommentThread(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	var req CreateCommentThreadRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	thread, comments, err := h.service.CreateCommentThread(userID, documentID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to create comment")
		return
	}
	c.JSON(http.StatusCreated, toCommentThreadResponse(thread, comments))
}

// ReplyCommentThread handles POST /doc-creation/comments/:id/replies.
func (h *Handler) ReplyCommentThread(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	threadID, ok := parseIDParam(c, "id", "Invalid comment thread ID")
	if !ok {
		return
	}
	var req ReplyCommentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	thread, comments, err := h.service.ReplyCommentThread(userID, threadID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to reply comment")
		return
	}
	c.JSON(http.StatusOK, toCommentThreadResponse(thread, comments))
}

// ResolveCommentThread handles POST /doc-creation/comments/:id/resolve.
func (h *Handler) ResolveCommentThread(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	threadID, ok := parseIDParam(c, "id", "Invalid comment thread ID")
	if !ok {
		return
	}
	thread, comments, err := h.service.ResolveCommentThread(userID, threadID)
	if err != nil {
		writeServiceError(c, err, "Failed to resolve comment")
		return
	}
	c.JSON(http.StatusOK, toCommentThreadResponse(thread, comments))
}

// RunPlanWebSearch handles POST /doc-creation/plans/:id/web-search.
func (h *Handler) RunPlanWebSearch(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	planID, ok := parseIDParam(c, "id", "Invalid plan ID")
	if !ok {
		return
	}
	var req WebSearchPlanRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	run, snapshots, err := h.service.RunPlanWebSearch(c.Request.Context(), userID, planID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to run plan web search")
		return
	}
	c.JSON(http.StatusOK, WebSearchPlanResponse{
		Run:       toDocWebSearchRunResponse(run),
		Snapshots: toDocWebSnapshotResponses(snapshots),
	})
}

// DiscoverPlanProjects handles POST /doc-creation/plans/:id/discover-projects.
func (h *Handler) DiscoverPlanProjects(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	planID, ok := parseIDParam(c, "id", "Invalid plan ID")
	if !ok {
		return
	}
	var req DiscoverProjectsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	plan, candidates, err := h.service.DiscoverPlanProjects(userID, planID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to discover projects")
		return
	}
	c.JSON(http.StatusOK, DiscoverProjectsResponse{
		Plan:       toPlanResponse(plan),
		Candidates: toProjectDiscoveryCandidateResponses(candidates),
	})
}

// GetWebSnapshot handles GET /doc-creation/web-snapshots/:id.
func (h *Handler) GetWebSnapshot(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	snapshotID, ok := parseIDParam(c, "id", "Invalid snapshot ID")
	if !ok {
		return
	}
	snapshot, err := h.service.GetWebSnapshot(userID, snapshotID)
	if err != nil {
		writeServiceError(c, err, "Failed to get web snapshot")
		return
	}
	c.JSON(http.StatusOK, toDocWebSnapshotResponse(snapshot))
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
	proposal, session, steps, events, edges, err := h.service.GetProposalTrace(userID, proposalID)
	if err != nil {
		writeServiceError(c, err, "Failed to get document proposal trace")
		return
	}
	stepResponses := make([]DocCreationTraceStepResponse, len(steps))
	for i := range steps {
		stepResponses[i] = toTraceStepResponse(&steps[i])
	}
	eventResponses := make([]DocCreationTraceEventResponse, len(events))
	for i := range events {
		eventResponses[i] = toTraceEventResponse(&events[i])
	}
	edgeResponses := make([]DocCreationTraceEdgeResponse, len(edges))
	for i := range edges {
		edgeResponses[i] = toTraceEdgeResponse(&edges[i])
	}
	c.JSON(http.StatusOK, ProposalTraceResponse{
		Proposal:     toProposalResponse(proposal),
		Session:      toTraceSessionResponse(session),
		Steps:        stepResponses,
		Events:       eventResponses,
		Edges:        edgeResponses,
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

// DistillParadigm handles POST /doc-creation/distill.
func (h *Handler) DistillParadigm(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	var req DistillParadigmRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	result, err := h.service.DistillParadigm(c.Request.Context(), userID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to distill document template paradigm")
		return
	}
	c.JSON(http.StatusCreated, toDistillParadigmResponse(result))
}

// ParadigmTurn handles POST /doc-creation/paradigm-turn.
func (h *Handler) ParadigmTurn(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	var req ParadigmTurnRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	result, err := h.service.ParadigmTurn(c.Request.Context(), userID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to run paradigm turn")
		return
	}
	c.JSON(http.StatusOK, result)
}

// ListParadigms handles GET /doc-creation/paradigms.
func (h *Handler) ListParadigms(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	paradigms, total, err := h.service.ListParadigms(userID)
	if err != nil {
		writeServiceError(c, err, "Failed to list writing paradigms")
		return
	}
	c.JSON(http.StatusOK, ListParadigmsResponse{Paradigms: paradigms, Total: total})
}

// GetParadigm handles GET /doc-creation/paradigms/:id.
func (h *Handler) GetParadigm(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	response, err := h.service.GetParadigm(userID, templateID)
	if err != nil {
		writeServiceError(c, err, "Failed to get writing paradigm")
		return
	}
	c.JSON(http.StatusOK, response)
}

// ListParadigmDocuments handles GET /doc-creation/paradigms/:id/documents.
func (h *Handler) ListParadigmDocuments(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	documents, total, err := h.service.ListBoundParadigmDocuments(userID, templateID)
	if err != nil {
		writeServiceError(c, err, "Failed to list writing paradigm documents")
		return
	}
	c.JSON(http.StatusOK, BoundParadigmDocumentsResponse{Documents: documents, Total: total})
}

// CreateParadigm handles POST /doc-creation/paradigms.
func (h *Handler) CreateParadigm(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	var req CreateParadigmRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	response, err := h.service.CreateParadigm(userID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to create writing paradigm")
		return
	}
	c.JSON(http.StatusCreated, response)
}

// CreateParadigmVersion handles POST /doc-creation/paradigms/:id/versions.
func (h *Handler) CreateParadigmVersion(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	var req CreateParadigmVersionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	response, err := h.service.CreateParadigmVersion(userID, templateID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to create writing paradigm version")
		return
	}
	c.JSON(http.StatusCreated, response)
}

// SetParadigmDefaultVersion handles POST /doc-creation/paradigms/:id/default-version.
func (h *Handler) SetParadigmDefaultVersion(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	var req SetParadigmDefaultVersionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	versionID, err := uuid.Parse(req.VersionID)
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid version ID", Details: err.Error()})
		return
	}
	response, err := h.service.SetParadigmDefaultVersion(userID, templateID, versionID)
	if err != nil {
		writeServiceError(c, err, "Failed to set writing paradigm default version")
		return
	}
	c.JSON(http.StatusOK, response)
}

// ArchiveParadigm handles POST /doc-creation/paradigms/:id/archive.
func (h *Handler) ArchiveParadigm(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	if err := h.service.ArchiveParadigm(userID, templateID); err != nil {
		writeServiceError(c, err, "Failed to archive writing paradigm")
		return
	}
	c.Status(http.StatusNoContent)
}

// PublishParadigm handles POST /doc-creation/paradigms/:id/publish.
func (h *Handler) PublishParadigm(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	response, err := h.service.PublishParadigm(userID, templateID)
	if err != nil {
		writeServiceError(c, err, "Failed to publish writing paradigm")
		return
	}
	c.JSON(http.StatusOK, response)
}

// UnpublishParadigm handles POST /doc-creation/paradigms/:id/unpublish.
func (h *Handler) UnpublishParadigm(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	response, err := h.service.UnpublishParadigm(userID, templateID)
	if err != nil {
		writeServiceError(c, err, "Failed to unpublish writing paradigm")
		return
	}
	c.JSON(http.StatusOK, response)
}

// ScanDraftDLP handles POST /doc-creation/drafts/:id/dlp-scan.
func (h *Handler) ScanDraftDLP(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	var req DLPScanDraftRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	run, findings, redactedMarkdown, err := h.service.ScanDraftDLP(c.Request.Context(), userID, documentID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to scan draft DLP")
		return
	}
	c.JSON(http.StatusOK, DLPDraftResponse{
		ScanRun:          *toDLPScanRunResponse(run),
		Findings:         toDLPFindingResponses(findings),
		RedactedMarkdown: redactedMarkdown,
	})
}

// RedactDraftDLP handles POST /doc-creation/drafts/:id/dlp-redact.
func (h *Handler) RedactDraftDLP(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	var req DLPRedactDraftRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	run, findings, redactedMarkdown, revision, err := h.service.RedactDraftDLP(c.Request.Context(), userID, documentID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to redact draft DLP")
		return
	}
	var revisionResponse *DocumentRevisionResponse
	if revision != nil {
		res := toRevisionResponse(revision)
		revisionResponse = &res
	}
	c.JSON(http.StatusOK, DLPDraftResponse{
		ScanRun:          *toDLPScanRunResponse(run),
		Findings:         toDLPFindingResponses(findings),
		RedactedMarkdown: redactedMarkdown,
		Revision:         revisionResponse,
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
		DiagramBlock:      ProposalDiagramBlockResponse(block),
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
