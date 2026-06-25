package doccreation

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// ListCommentThreads handles GET /doc-creation/drafts/:id/comments.
func (h *Handler) ListCommentThreads(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	threads, commentsByThread, err := h.service.ListCommentThreads(userID, documentID)
	if err != nil {
		writeServiceError(c, err, "Failed to list comments")
		return
	}
	responses := make([]DocumentCommentThreadResponse, len(threads))
	for i := range threads {
		responses[i] = toCommentThreadResponse(&threads[i], commentsByThread[threads[i].ID])
	}
	c.JSON(http.StatusOK, ListCommentThreadsResponse{Threads: responses, Total: len(responses)})
}

// CreateCommentThread handles POST /doc-creation/drafts/:id/comments.
func (h *Handler) CreateCommentThread(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	var req CreateCommentThreadRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	thread, comments, err := h.service.CreateCommentThread(userID, documentID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to create comment")
		return
	}
	c.JSON(http.StatusCreated, toCommentThreadResponse(thread, comments))
}

// ReplyCommentThread handles POST /doc-creation/comments/:id/replies.
func (h *Handler) ReplyCommentThread(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	threadID, ok := parseIDParam(c, "id", "Invalid comment thread ID")
	if !ok {
		return
	}
	var req ReplyCommentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	thread, comments, err := h.service.ReplyCommentThread(userID, threadID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to reply comment")
		return
	}
	c.JSON(http.StatusOK, toCommentThreadResponse(thread, comments))
}

// ResolveCommentThread handles POST /doc-creation/comments/:id/resolve.
func (h *Handler) ResolveCommentThread(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	threadID, ok := parseIDParam(c, "id", "Invalid comment thread ID")
	if !ok {
		return
	}
	thread, comments, err := h.service.ResolveCommentThread(userID, threadID)
	if err != nil {
		writeServiceError(c, err, "Failed to resolve comment")
		return
	}
	c.JSON(http.StatusOK, toCommentThreadResponse(thread, comments))
}
