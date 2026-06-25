package doccreation

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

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
