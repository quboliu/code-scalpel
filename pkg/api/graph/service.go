package graph

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

var (
	ErrProjectNotFound = errors.New("project not found")
	ErrNotAuthorized   = errors.New("not authorized to access this project")
)

// Service handles graph query business logic.
type Service struct {
	db          *gorm.DB
	neo4jClient *neo4j.Client
	mu          sync.Mutex
	cache       map[string]graphCacheEntry
	lastCleanup time.Time
}

// NewService creates a new graph service.
func NewService(db *gorm.DB, neo4jClient *neo4j.Client) *Service {
	return &Service{
		db:          db,
		neo4jClient: neo4jClient,
		cache:       make(map[string]graphCacheEntry),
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

	cacheKey, err := s.buildCacheKey(ctx, projectID, maxNodes)
	if err != nil {
		return nil, err
	}

	if cached, ok := s.getCached(cacheKey); ok {
		metrics.GraphCacheRequestsTotal.WithLabelValues("hit").Inc()
		response := cached
		return &response, nil
	}
	metrics.GraphCacheRequestsTotal.WithLabelValues("miss").Inc()

	// Query Neo4j for graph data
	graphData, err := s.neo4jClient.GetProjectGraph(ctx, projectID.String(), maxNodes)
	if err != nil {
		return nil, err
	}

	response := GraphResponse{
		Nodes:      graphData.Nodes,
		Edges:      graphData.Edges,
		TotalNodes: len(graphData.Nodes),
		TotalEdges: len(graphData.Edges),
	}
	s.setCached(cacheKey, response)
	return &response, nil
}

const (
	graphCacheTTL             = 2 * time.Minute
	graphCacheCleanupInterval = 5 * time.Minute
)

type graphCacheEntry struct {
	response  GraphResponse
	expiresAt time.Time
}

func (s *Service) buildCacheKey(ctx context.Context, projectID uuid.UUID, maxNodes int) (string, error) {
	var latestSuccess models.Job
	err := s.db.WithContext(ctx).
		Where("project_id = ? AND status = ?", projectID, models.JobStatusSuccess).
		Order("completed_at DESC NULLS LAST").
		Limit(1).
		First(&latestSuccess).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return "", err
	}

	version := "none"
	if err == nil && latestSuccess.CompletedAt != nil {
		version = latestSuccess.CompletedAt.UTC().Format(time.RFC3339Nano)
	}

	return fmt.Sprintf("%s:%d:%s", projectID.String(), maxNodes, version), nil
}

func (s *Service) getCached(key string) (GraphResponse, bool) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cleanupExpiredLocked(now)
	entry, ok := s.cache[key]
	if !ok || !entry.expiresAt.After(now) {
		return GraphResponse{}, false
	}
	return entry.response, true
}

func (s *Service) setCached(key string, response GraphResponse) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cleanupExpiredLocked(now)
	s.cache[key] = graphCacheEntry{
		response:  response,
		expiresAt: now.Add(graphCacheTTL),
	}
}

func (s *Service) cleanupExpiredLocked(now time.Time) {
	if now.Sub(s.lastCleanup) < graphCacheCleanupInterval {
		return
	}
	for key, entry := range s.cache {
		if entry.expiresAt.After(now) {
			continue
		}
		delete(s.cache, key)
	}
	s.lastCleanup = now
}
