package drawchat

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

// Handler exposes one POST endpoint: /api/v1/draw-agent/chat.
// Unlike Cody (which is two-step: POST returns sessionID, GET streams),
// drawchat uses a single SSE response — simpler client code, no session table.
//
// If you later need session persistence (replay / resume) or multi-tab fanout,
// upgrade to Cody's pattern. For now the V3 chat is purely live: one POST
// = one stream = the user must stay connected.
type Handler struct {
	service *Service
}

// NewHandler wraps a Service.
func NewHandler(s *Service) *Handler { return &Handler{service: s} }

// RegisterRoutes installs the /draw-agent/chat route under the given group.
// The route is authenticated per project convention.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	g := rg.Group("/draw-agent", authMiddleware)
	g.POST("/chat", h.Chat)
}

// Chat receives a V3 protocol request and streams SSE events as the agent
// produces them. Each event is rendered as
//
//	event: <type>
//	data: <json>
//
//	(blank line)
//
// per the standard text/event-stream format. The client side parses with a
// reader-based loop (not EventSource, which can't POST).
func (h *Handler) Chat(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	var req Request
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	prepared, err := h.service.PrepareParadigmReferences(c.Request.Context(), userID, req)
	if err != nil {
		switch {
		case errors.Is(err, paradigmreference.ErrInvalidReference):
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		case errors.Is(err, paradigmreference.ErrReferenceNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "paradigm reference not found"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to resolve paradigm references"})
		}
		return
	}
	req = prepared

	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	ctx := c.Request.Context()
	// Buffered so a slow client doesn't block Service.Run forever; if buffer
	// fills (e.g. user disconnected), the next push blocks and ctx.Done in
	// Run breaks the loop.
	out := make(chan ChatEvent, 16)

	go func() {
		defer close(out)
		h.service.Run(ctx, userID, req, out)
	}()

	for {
		select {
		case <-ctx.Done():
			return
		case ev, ok := <-out:
			if !ok {
				return
			}
			writeSSE(c, ev)
			if ev.Type == "done" || ev.Type == "error" {
				return
			}
		}
	}
}

func writeSSE(c *gin.Context, ev ChatEvent) {
	payload, err := json.Marshal(ev.Data)
	if err != nil {
		return
	}
	_, _ = fmt.Fprintf(c.Writer, "event: %s\ndata: %s\n\n", ev.Type, string(payload))
	c.Writer.Flush()
}
