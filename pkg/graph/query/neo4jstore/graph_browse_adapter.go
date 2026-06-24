package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// GraphBrowseAdapter satisfies query.GraphBrowseReader against Neo4j.
type GraphBrowseAdapter struct {
	client *neo4jclient.Client
}

func NewGraphBrowseAdapter(client *neo4jclient.Client) *GraphBrowseAdapter {
	return &GraphBrowseAdapter{client: client}
}

var _ query.GraphBrowseReader = (*GraphBrowseAdapter)(nil)

func (a *GraphBrowseAdapter) ProjectGraph(ctx context.Context, projectID string, maxNodes int) (*neo4jclient.GraphData, error) {
	return a.client.GetProjectGraph(ctx, projectID, maxNodes)
}

func (a *GraphBrowseAdapter) LayoutCommunities(ctx context.Context, projectID string) (*neo4jclient.LayoutCommunitiesData, error) {
	return a.client.GetLayoutCommunities(ctx, projectID)
}

func (a *GraphBrowseAdapter) PackageGraph(ctx context.Context, projectID string) (*neo4jclient.PackageGraphData, error) {
	return a.client.GetPackageGraph(ctx, projectID)
}

func (a *GraphBrowseAdapter) PackageStructure(ctx context.Context, projectID, packageName string) (*neo4jclient.PackageStructureData, error) {
	return a.client.GetPackageStructure(ctx, projectID, packageName)
}

func (a *GraphBrowseAdapter) SubgraphByEntityIDs(ctx context.Context, projectID string, entityIDs []string) (*neo4jclient.GraphData, error) {
	return a.client.GetSubgraphByEntityIDs(ctx, projectID, entityIDs)
}

func (a *GraphBrowseAdapter) SubgraphByNames(ctx context.Context, projectID string, names []string) (*neo4jclient.GraphData, error) {
	return a.client.GetSubgraphByNames(ctx, projectID, names)
}
