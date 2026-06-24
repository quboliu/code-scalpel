package memstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// KnowledgeFake is an in-memory query.KnowledgeReader. Tests seed facts per
// project so Cards UA KnowledgeGraph/DomainGraph service behavior is testable
// without Neo4j.
type KnowledgeFake struct {
	Facts    map[string]*neo4jclient.GraphData
	Errors   map[string]error
	MaxNodes map[string]int
}

var _ query.KnowledgeReader = (*KnowledgeFake)(nil)

func (f *KnowledgeFake) ReadKnowledgeFacts(_ context.Context, projectID string, maxNodes int) (*neo4jclient.GraphData, error) {
	if f == nil {
		return nil, nil
	}
	if f.MaxNodes != nil {
		f.MaxNodes[projectID] = maxNodes
	}
	if err := f.Errors[projectID]; err != nil {
		return nil, err
	}
	return f.Facts[projectID], nil
}
