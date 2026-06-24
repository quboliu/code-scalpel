package memstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// ParentEntityFake is an in-memory query.ParentEntityReader for RAG context tests.
type ParentEntityFake struct {
	Parents map[string]map[string]query.ParentEntity
	Errors  map[string]map[string]error
	Calls   []ParentEntityCall
}

type ParentEntityCall struct {
	ProjectID string
	EntityID  string
}

var _ query.ParentEntityReader = (*ParentEntityFake)(nil)

func (f *ParentEntityFake) ParentEntity(_ context.Context, projectID string, entityID string) (*query.ParentEntity, error) {
	if f == nil {
		return nil, nil
	}
	f.Calls = append(f.Calls, ParentEntityCall{ProjectID: projectID, EntityID: entityID})
	if byEntity := f.Errors[projectID]; byEntity != nil {
		if err := byEntity[entityID]; err != nil {
			return nil, err
		}
	}
	if byEntity := f.Parents[projectID]; byEntity != nil {
		if parent, ok := byEntity[entityID]; ok {
			cp := parent
			return &cp, nil
		}
	}
	return nil, nil
}
