package doccreation

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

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
