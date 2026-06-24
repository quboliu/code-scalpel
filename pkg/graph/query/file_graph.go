package query

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// FileGraphReader is the file-scoped graph seam. The DTO still lives in
// pkg/graph/neo4j while this slice removes direct *neo4j.Client knowledge from
// Graph HTTP service.
type FileGraphReader interface {
	FileGraph(ctx context.Context, projectID, filePath string, maxExternal int) (*neo4jclient.FileGraphResult, error)
}
