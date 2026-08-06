package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

type TypeSurfaceAdapter struct {
	client *neo4jclient.Client
}

func NewTypeSurfaceAdapter(client *neo4jclient.Client) *TypeSurfaceAdapter {
	return &TypeSurfaceAdapter{client: client}
}

var _ query.TypeSurfaceReader = (*TypeSurfaceAdapter)(nil)

func (a *TypeSurfaceAdapter) TypeRelations(ctx context.Context, projectID string, maxTypes, maxMethods int) (neo4jclient.TypeRelations, error) {
	return a.client.GetTypeRelations(ctx, projectID, maxTypes, maxMethods)
}

func (a *TypeSurfaceAdapter) InterfaceSurface(ctx context.Context, projectID string, maxIfaces, maxFuncs int) (neo4jclient.InterfaceSurface, error) {
	return a.client.GetInterfaceSurface(ctx, projectID, maxIfaces, maxFuncs)
}
