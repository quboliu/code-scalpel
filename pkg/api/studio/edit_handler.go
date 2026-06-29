package studio

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Edit handles POST /studio/edit (auth, owner-scoped). It builds an LLM request
// from the source + annotations + instruction and returns the edited source
// (source-backed file types) or a textual suggestion (visual file types).
func (h *Handler) Edit(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	var req EditRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body"})
		return
	}

	resp, err := h.editService.Edit(c.Request.Context(), req)
	if err != nil {
		switch {
		case errors.Is(err, ErrEditUnsupportedType), errors.Is(err, ErrEditInvalidInput):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
		case errors.Is(err, ErrEditLLMUnavailable):
			c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: err.Error()})
		case errors.Is(err, ErrEditCompletionFailed), errors.Is(err, ErrEditEmptyResponse):
			c.JSON(http.StatusBadGateway, ErrorResponse{Error: "AI edit failed"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "AI edit failed"})
		}
		return
	}

	c.JSON(http.StatusOK, resp)
}

// Capabilities handles GET /studio/capabilities (auth). It reports whether the
// resolved model supports image input so the frontend can toggle image capture.
func (h *Handler) Capabilities(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	c.JSON(http.StatusOK, h.editService.Capabilities(c.Request.Context()))
}
