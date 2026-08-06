package doccreation

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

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
		Proposal:           toProposalResponse(proposal),
		Session:            toTraceSessionResponse(session),
		Steps:              stepResponses,
		Events:             eventResponses,
		Edges:              edgeResponses,
		EvidenceRefs:       rawOrDefault(proposal.EvidenceRefs, "[]"),
		ResolvedReferences: resolvedReferencesFromProposalPatch(proposal.PatchJSON),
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
		DiagramSet:        toDiagramAssetResponse(diagram),
		DiagramSetVersion: toDiagramAssetVersionResponse(*version),
		DiagramBlock:      ProposalDiagramBlockResponse(block),
	})
}
