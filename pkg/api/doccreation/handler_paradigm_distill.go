package doccreation

import (
	"net/http"

	"github.com/gin-gonic/gin"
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
