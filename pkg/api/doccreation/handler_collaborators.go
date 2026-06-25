package doccreation

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func (h *Handler) ListCollaborators(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	collaborators, err := h.service.ListCollaborators(userID, documentID)
	if err != nil {
		writeServiceError(c, err, "Failed to list collaborators")
		return
	}
	responses := make([]DocumentCollaboratorResponse, len(collaborators))
	for i := range collaborators {
		responses[i] = toCollaboratorResponse(&collaborators[i])
	}
	c.JSON(http.StatusOK, ListCollaboratorsResponse{Collaborators: responses, Total: len(responses)})
}

func (h *Handler) AddCollaborator(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	var req UpsertCollaboratorRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	collaborator, err := h.service.AddCollaborator(userID, documentID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to add collaborator")
		return
	}
	c.JSON(http.StatusCreated, toCollaboratorResponse(collaborator))
}

func (h *Handler) RemoveCollaborator(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	documentID, ok := parseIDParam(c, "id", "Invalid document ID")
	if !ok {
		return
	}
	collaboratorUserID, err := uuid.Parse(c.Param("userId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid collaborator user ID"})
		return
	}
	if err := h.service.RemoveCollaborator(userID, documentID, collaboratorUserID); err != nil {
		writeServiceError(c, err, "Failed to remove collaborator")
		return
	}
	c.Status(http.StatusNoContent)
}
