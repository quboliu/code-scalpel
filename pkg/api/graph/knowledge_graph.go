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

const cardsUaKnowledgeMaxNodes = 2000

// GetCardsUaKnowledgeGraph handles the optional UA native Knowledge Graph source for Cards.
//
// Neo4j remains the single source of truth. This endpoint returns a UA-shaped read
// model derived from the existing graph service so the Cards Knowledge view does not
// need to understand raw Neo4j labels and properties.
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

	graph, err := h.service.GetCardsUaKnowledgeGraph(c.Request.Context(), projectID, userID)
	if err != nil {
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

	c.JSON(http.StatusOK, graph)
}

func (s *Service) GetCardsUaKnowledgeGraph(ctx context.Context, projectID, userID uuid.UUID) (*CardsUaKnowledgeGraphResponse, error) {
	project, err := s.loadAccessibleProject(ctx, projectID, userID)
	if err != nil {
		return nil, err
	}
	if s.neo4jClient == nil {
		return nil, ErrCardsUaKnowledgeGraphNotAvailable
	}

	graph, err := s.GetProjectGraph(ctx, projectID, userID, cardsUaKnowledgeMaxNodes)
	if err != nil {
		return nil, err
	}
	return BuildCardsUaKnowledgeGraph(project, graph), nil
}
