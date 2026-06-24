package memstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// CodeDisplayFake is an in-memory query.CodeDisplayReader. Tests seed per-project
// projections so Cards native CodeGraph service behavior is testable without Neo4j.
type CodeDisplayFake struct {
	Projections map[string]*neo4jclient.CodeDisplayProjection
}

var _ query.CodeDisplayReader = (*CodeDisplayFake)(nil)

func (f *CodeDisplayFake) ReadCodeDisplayProjection(_ context.Context, projectID string, _ neo4jclient.CodeDisplayBudget) (*neo4jclient.CodeDisplayProjection, error) {
	if f == nil {
		return nil, nil
	}
	return f.Projections[projectID], nil
}
