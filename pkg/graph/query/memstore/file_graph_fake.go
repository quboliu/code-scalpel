package memstore

import (
	"context"
	"fmt"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// FileGraphFake is an in-memory query.FileGraphReader for Graph service tests.
type FileGraphFake struct {
	Results      map[string]*neo4jclient.FileGraphResult
	Errors       map[string]error
	MaxExternals map[string]int
}

var _ query.FileGraphReader = (*FileGraphFake)(nil)

func (f *FileGraphFake) FileGraph(_ context.Context, projectID, filePath string, maxExternal int) (*neo4jclient.FileGraphResult, error) {
	if f == nil {
		return nil, nil
	}
	key := FileGraphKey(projectID, filePath)
	if f.MaxExternals != nil {
		f.MaxExternals[key] = maxExternal
	}
	if err := f.Errors[key]; err != nil {
		return nil, err
	}
	return f.Results[key], nil
}

func FileGraphKey(projectID, filePath string) string {
	return fmt.Sprintf("%s:%s", projectID, filePath)
}
