package memstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// GraphSchemaFake is an in-memory query.GraphSchemaReader for QA prompt tests.
type GraphSchemaFake struct {
	Schemas map[string]string
	Errors  map[string]error
	Calls   []string
}

var _ query.GraphSchemaReader = (*GraphSchemaFake)(nil)

func (f *GraphSchemaFake) GraphSchema(_ context.Context, projectID string) (string, error) {
	if f == nil {
		return "", nil
	}
	f.Calls = append(f.Calls, projectID)
	if err := f.Errors[projectID]; err != nil {
		return "", err
	}
	return f.Schemas[projectID], nil
}
