package graph

import (
	"context"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

var ErrCardsUaDomainGraphNotAvailable = errors.New("cards ua domain graph is not available")

// GetCardsUaDomainGraph handles the optional UA native DomainGraph source for Cards.
//
// Neo4j remains the single source of truth. The response is a UA-shaped domain
// read model derived from package, file, symbol, and relationship facts.
func (h *Handler) GetCardsUaDomainGraph(c *gin.Context) {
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

	graph, err := h.service.GetCardsUaDomainGraph(c.Request.Context(), projectID, userID)
	if err != nil {
		if errors.Is(err, ErrCardsUaDomainGraphNotAvailable) {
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
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get UA domain graph"})
		return
	}

	c.JSON(http.StatusOK, graph)
}

func (s *Service) GetCardsUaDomainGraph(ctx context.Context, projectID, userID uuid.UUID) (*CardsUaDomainGraphResponse, error) {
	project, err := s.loadAccessibleProject(ctx, projectID, userID)
	if err != nil {
		return nil, err
	}
	if s.knowledgeReader == nil {
		return nil, ErrCardsUaDomainGraphNotAvailable
	}

	version, err := s.latestGraphAnalysisVersion(ctx, projectID)
	if err != nil {
		return nil, err
	}
	graph, err := s.getCardsUaKnowledgeBaseGraph(ctx, projectID, version)
	if err != nil {
		return nil, err
	}
	return BuildCardsUaDomainGraph(project, graph), nil
}
