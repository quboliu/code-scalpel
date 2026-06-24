package query

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// KnowledgeReader is the Cards UA KnowledgeGraph facts seam. The DTO still lives
// in pkg/graph/neo4j while this slice removes direct *neo4j.Client knowledge from
// Graph HTTP service.
type KnowledgeReader interface {
	ReadKnowledgeFacts(ctx context.Context, projectID string, maxNodes int) (*neo4jclient.GraphData, error)
}
