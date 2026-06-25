package doccreation

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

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
