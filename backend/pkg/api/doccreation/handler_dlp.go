package doccreation

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// ScanDraftDLP handles POST /doc-creation/drafts/:id/dlp-scan.
func (h *Handler) ScanDraftDLP(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	var req DLPScanDraftRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	run, findings, redactedMarkdown, err := h.service.ScanDraftDLP(c.Request.Context(), userID, documentID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to scan draft DLP")
		return
	}
	c.JSON(http.StatusOK, DLPDraftResponse{
		ScanRun:          *toDLPScanRunResponse(run),
		Findings:         toDLPFindingResponses(findings),
		RedactedMarkdown: redactedMarkdown,
	})
}

// RedactDraftDLP handles POST /doc-creation/drafts/:id/dlp-redact.
func (h *Handler) RedactDraftDLP(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	var req DLPRedactDraftRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	run, findings, redactedMarkdown, revision, err := h.service.RedactDraftDLP(c.Request.Context(), userID, documentID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to redact draft DLP")
		return
	}
	var revisionResponse *DocumentRevisionResponse
	if revision != nil {
		res := toRevisionResponse(revision)
		revisionResponse = &res
	}
	c.JSON(http.StatusOK, DLPDraftResponse{
		ScanRun:          *toDLPScanRunResponse(run),
		Findings:         toDLPFindingResponses(findings),
		RedactedMarkdown: redactedMarkdown,
		Revision:         revisionResponse,
	})
}
