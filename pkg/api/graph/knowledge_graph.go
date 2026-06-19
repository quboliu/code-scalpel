package graph

import (
	"context"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

var ErrCardsUaKnowledgeGraphNotAvailable = errors.New("cards ua knowledge graph is not available")

// GetCardsUaKnowledgeGraph handles the optional UA native Knowledge Graph source for Cards.
//
// The endpoint exists before the producer is implemented so the frontend can probe it
// without generating browser-level 404 console errors. Returning 204 means "valid
// project, no native UA knowledge graph content yet"; the Cards UI then falls back to
// its current projection graph.
func (h *Handler) GetCardsUaKnowledgeGraph(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	if err := h.service.GetCardsUaKnowledgeGraph(c.Request.Context(), projectID, userID); err != nil {
		if errors.Is(err, ErrCardsUaKnowledgeGraphNotAvailable) {
			c.Status(http.StatusNoContent)
			return
		}
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get UA knowledge graph"})
		return
	}

	c.Status(http.StatusNoContent)
}

func (s *Service) GetCardsUaKnowledgeGraph(ctx context.Context, projectID, userID uuid.UUID) error {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return err
	}
	return ErrCardsUaKnowledgeGraphNotAvailable
}
