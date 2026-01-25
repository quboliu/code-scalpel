package graph

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

var (
	ErrProjectNotFound = errors.New("project not found")
	ErrNotAuthorized   = errors.New("not authorized to access this project")
)

// Service handles graph query business logic.
type Service struct {
	db          *gorm.DB
	neo4jClient *neo4j.Client
}

// NewService creates a new graph service.
func NewService(db *gorm.DB, neo4jClient *neo4j.Client) *Service {
	return &Service{
		db:          db,
		neo4jClient: neo4jClient,
	}
}

// GetProjectGraph retrieves graph data for a project.
func (s *Service) GetProjectGraph(ctx context.Context, projectID, userID uuid.UUID, maxNodes int) (*GraphResponse, error) {
	// Verify project access
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}

	// Check access
	if project.OwnerID != userID && project.Visibility != models.VisibilityPublic {
		return nil, ErrNotAuthorized
	}

	// Query Neo4j for graph data
	graphData, err := s.neo4jClient.GetProjectGraph(ctx, projectID.String(), maxNodes)
	if err != nil {
		return nil, err
	}

	return &GraphResponse{
		Nodes:      graphData.Nodes,
		Edges:      graphData.Edges,
		TotalNodes: len(graphData.Nodes),
		TotalEdges: len(graphData.Edges),
	}, nil
}
