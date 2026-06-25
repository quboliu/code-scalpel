package doccreation

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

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
