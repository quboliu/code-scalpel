package memstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

type SearchEntitiesCall struct {
	ProjectID string
	Keyword   string
	Kind      string
	Limit     int
}

// EntitySearchFake is a scriptable in-memory query.EntitySearchReader for tool tests.
type EntitySearchFake struct {
	SearchEntitiesFunc  func(context.Context, string, string, string, int) ([]query.EntitySummary, error)
	SearchEntitiesCalls []SearchEntitiesCall
}

var _ query.EntitySearchReader = (*EntitySearchFake)(nil)

func (f *EntitySearchFake) SearchEntities(ctx context.Context, projectID, keyword, kind string, limit int) ([]query.EntitySummary, error) {
	if f != nil {
		f.SearchEntitiesCalls = append(f.SearchEntitiesCalls, SearchEntitiesCall{
			ProjectID: projectID,
			Keyword:   keyword,
			Kind:      kind,
			Limit:     limit,
		})
		if f.SearchEntitiesFunc != nil {
			return f.SearchEntitiesFunc(ctx, projectID, keyword, kind, limit)
		}
	}
	return nil, nil
}
