package doccollection

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// GetDocumentPreview handles GET /documents/:id/preview.
func (h *Handler) GetDocumentPreview(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	documentID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid document ID"})
		return
	}

	preview, err := h.service.GetDocumentPreview(c.Request.Context(), documentID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrDocumentNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document not found"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get document preview"})
		}
		return
	}

	c.JSON(http.StatusOK, preview)
}
