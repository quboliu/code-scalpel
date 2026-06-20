package graph

import (
	"context"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

var ErrCardsUaCodeGraphNotAvailable = errors.New("cards ua code graph is not available")

// GetCardsUaCodeGraph handles the optional UA native CodeGraph source for Cards.
//
// Neo4j remains the single source of truth. The response is a UA-shaped CodeGraph
// read model derived from package, file, symbol, and relationship facts so the
// Cards structural view can render without first consuming the Map GeoJSON
// product. Auth, project access, and error conventions mirror /graph/domain and
// /graph/knowledge (204 when the producer is unavailable; 403/404/500 as usual).
func (h *Handler) GetCardsUaCodeGraph(c *gin.Context) {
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

	graph, err := h.service.GetCardsUaCodeGraph(c.Request.Context(), projectID, userID)
	if err != nil {
		if errors.Is(err, ErrCardsUaCodeGraphNotAvailable) {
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
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get UA code graph"})
		return
	}

	c.JSON(http.StatusOK, graph)
}

func (s *Service) GetCardsUaCodeGraph(ctx context.Context, projectID, userID uuid.UUID) (*CardsUaCodeGraphResponse, error) {
	project, err := s.loadAccessibleProject(ctx, projectID, userID)
	if err != nil {
		return nil, err
	}
	if s.neo4jClient == nil {
		return nil, ErrCardsUaCodeGraphNotAvailable
	}

	version, err := s.latestGraphAnalysisVersion(ctx, projectID)
	if err != nil {
		return nil, err
	}
	graph, err := s.getCardsUaKnowledgeBaseGraph(ctx, projectID, version)
	if err != nil {
		return nil, err
	}
	return BuildCardsUaCodeGraph(project, graph), nil
}
