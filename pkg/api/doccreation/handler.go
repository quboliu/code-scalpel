package doccreation

import "github.com/gin-gonic/gin"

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
