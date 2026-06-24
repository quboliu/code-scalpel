package graph

import (
	"context"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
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
	if s.knowledgeReader == nil {
		return nil, ErrCardsUaKnowledgeGraphNotAvailable
	}

	version, err := s.latestGraphAnalysisVersion(ctx, projectID)
	if err != nil {
		return nil, err
	}

	responseCacheKey := cardsUaKnowledgeResponseCacheKey(projectID, version)
	if cached, ok := s.getCachedCardsUaKnowledge(responseCacheKey); ok {
		response := cached
		return &response, nil
	}

	built, err, _ := s.cardsUaKnowledgeGroup.Do(responseCacheKey, func() (any, error) {
		if cached, ok := s.getCachedCardsUaKnowledge(responseCacheKey); ok {
			return cached, nil
		}

		graph, err := s.getCardsUaKnowledgeBaseGraph(ctx, projectID, version)
		if err != nil {
			return CardsUaKnowledgeGraphResponse{}, err
		}
		response := s.buildCardsUaKnowledgeGraphWithSemanticAssets(ctx, projectID, version, project, graph)
		s.setCachedCardsUaKnowledge(responseCacheKey, *response)
		return *response, nil
	})
	if err != nil {
		return nil, err
	}
	response, ok := built.(CardsUaKnowledgeGraphResponse)
	if !ok {
		return nil, errors.New("cards ua knowledge graph singleflight returned unexpected type")
	}
	return &response, nil
}

func (s *Service) getCardsUaKnowledgeBaseGraph(ctx context.Context, projectID uuid.UUID, version string) (*GraphResponse, error) {
	cacheKey := cardsUaKnowledgeBaseGraphCacheKey(projectID, version)
	if cached, ok := s.getCachedGraph(cacheKey); ok {
		graph := cached
		return &graph, nil
	}
	if s.knowledgeReader == nil {
		return nil, ErrCardsUaKnowledgeGraphNotAvailable
	}
	facts, err := s.knowledgeReader.ReadKnowledgeFacts(ctx, projectID.String(), cardsUaKnowledgeMaxNodes)
	if err != nil {
		return nil, err
	}
	graph := graphResponseFromKnowledgeFacts(facts, version)
	s.setCachedGraph(cacheKey, *graph)
	return graph, nil
}

func cardsUaKnowledgeResponseCacheKey(projectID uuid.UUID, version string) string {
	return "cards-knowledge-response:" + projectID.String() + ":" + version
}

func cardsUaKnowledgeBaseGraphCacheKey(projectID uuid.UUID, version string) string {
	return "cards-knowledge:" + projectID.String() + ":" + version
}

func (s *Service) buildCardsUaKnowledgeGraphWithSemanticAssets(
	ctx context.Context,
	projectID uuid.UUID,
	version string,
	project *models.Project,
	graph *GraphResponse,
) *CardsUaKnowledgeGraphResponse {
	out := BuildCardsUaKnowledgeGraph(project, graph)
	assets := s.loadCardsUaSemanticAssets(ctx, projectID, version, out)
	if assets.Empty() {
		return out
	}
	return MergeCardsUaSemanticAssets(out, assets)
}

func graphResponseFromKnowledgeFacts(facts *query.GraphData, graphVersion string) *GraphResponse {
	if facts == nil {
		facts = &query.GraphData{}
	}
	return &GraphResponse{
		Nodes:         graphNodesFromQuery(facts.Nodes),
		Edges:         graphEdgesFromQuery(facts.Edges),
		TotalNodes:    len(facts.Nodes),
		TotalEdges:    len(facts.Edges),
		GraphVersion:  graphVersion,
		LayoutVersion: layoutVersionFromQueryNodes(facts.Nodes),
	}
}

func graphNodesFromQuery(nodes []query.GraphNode) []GraphNode {
	out := make([]GraphNode, 0, len(nodes))
	for _, n := range nodes {
		out = append(out, graphNodeFromQuery(n))
	}
	return out
}

func graphNodeFromQuery(n query.GraphNode) GraphNode {
	props := n.Properties
	return GraphNode{
		ID:            n.ID,
		Type:          n.Type,
		Name:          n.Name,
		Properties:    props,
		LayoutX:       floatPointerFromAny(props["layout_x"]),
		LayoutY:       floatPointerFromAny(props["layout_y"]),
		CommunityID:   stringFromAny(props["community_id"]),
		LayoutVersion: stringFromAny(props["layout_version"]),
	}
}

func graphEdgesFromQuery(edges []query.GraphEdge) []neo4j.Edge {
	out := make([]neo4j.Edge, 0, len(edges))
	for _, edge := range edges {
		out = append(out, neo4j.Edge{
			Source:     edge.Source,
			Target:     edge.Target,
			Type:       edge.Type,
			Properties: edge.Properties,
		})
	}
	return out
}

func layoutVersionFromQueryNodes(nodes []query.GraphNode) string {
	version := ""
	for _, n := range nodes {
		v := stringFromAny(n.Properties["layout_version"])
		if v > version {
			version = v
		}
	}
	return version
}
