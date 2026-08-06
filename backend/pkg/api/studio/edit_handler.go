package studio

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Edit handles POST /studio/edit (auth, owner-scoped). It streams edited source
// chunks as SSE, using the same event frame shape as DrawChat.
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

	events, err := h.editService.StreamEdit(c.Request.Context(), req)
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

	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	ctx := c.Request.Context()
	for {
		select {
		case <-ctx.Done():
			return
		case ev, ok := <-events:
			if !ok {
				return
			}
			writeEditSSE(c, ev)
			if ev.Type == "done" || ev.Type == "error" {
				return
			}
		}
	}
}

func writeEditSSE(c *gin.Context, ev EditEvent) {
	payload, err := json.Marshal(ev.Data)
	if err != nil {
		return
	}
	_, _ = fmt.Fprintf(c.Writer, "event: %s\ndata: %s\n\n", ev.Type, string(payload))
	c.Writer.Flush()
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
