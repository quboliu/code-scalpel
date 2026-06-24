package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// FileGraphAdapter satisfies query.FileGraphReader against Neo4j.
type FileGraphAdapter struct {
	client *neo4jclient.Client
}

func NewFileGraphAdapter(client *neo4jclient.Client) *FileGraphAdapter {
	return &FileGraphAdapter{client: client}
}

var _ query.FileGraphReader = (*FileGraphAdapter)(nil)

func (a *FileGraphAdapter) FileGraph(ctx context.Context, projectID, filePath string, maxExternal int) (*neo4jclient.FileGraphResult, error) {
	return a.client.GetFileGraph(ctx, projectID, filePath, maxExternal)
}
