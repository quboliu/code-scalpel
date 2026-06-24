package doccreation

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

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
	responses := make([]DocumentItemResponse, len(docs))
	for i := range docs {
		responses[i] = toDocumentItemResponse(&docs[i])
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
		SpaceItem:     toPublishedSpaceItemResponse(item),
		SpaceRevision: toPublishedSpaceRevisionResponse(spaceRevision),
	})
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
