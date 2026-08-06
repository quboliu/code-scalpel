package memstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// CodeDisplayFake is an in-memory query.CodeDisplayReader. Tests seed per-project
// projections so Cards native CodeGraph service behavior is testable without Neo4j.
type CodeDisplayFake struct {
	Projections map[string]*query.CodeDisplayProjection
}

var _ query.CodeDisplayReader = (*CodeDisplayFake)(nil)

func (f *CodeDisplayFake) ReadCodeDisplayProjection(_ context.Context, projectID string, _ query.CodeDisplayBudget) (*query.CodeDisplayProjection, error) {
	if f == nil {
		return nil, nil
	}
	return f.Projections[projectID], nil
}
