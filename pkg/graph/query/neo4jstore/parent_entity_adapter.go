package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// ParentEntityAdapter satisfies query.ParentEntityReader against Neo4j.
type ParentEntityAdapter struct {
	client *neo4jclient.Client
}

func NewParentEntityAdapter(client *neo4jclient.Client) *ParentEntityAdapter {
	return &ParentEntityAdapter{client: client}
}

var _ query.ParentEntityReader = (*ParentEntityAdapter)(nil)

func (a *ParentEntityAdapter) ParentEntity(ctx context.Context, projectID string, entityID string) (*query.ParentEntity, error) {
	parent, err := a.client.GetParentEntity(ctx, projectID, entityID)
	if err != nil || parent == nil {
		return nil, err
	}
	return &query.ParentEntity{
		EntityID:      parent.EntityID,
		Name:          parent.Name,
		QualifiedName: parent.QualifiedName,
		EntityType:    parent.EntityType,
		File:          parent.File,
		StartLine:     parent.StartLine,
		EndLine:       parent.EndLine,
		Signature:     parent.Signature,
	}, nil
}
