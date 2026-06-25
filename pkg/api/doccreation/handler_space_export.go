package doccreation

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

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
