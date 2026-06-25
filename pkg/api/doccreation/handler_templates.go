package doccreation

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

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
