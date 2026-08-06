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

func (a *GraphBrowseAdapter) ProjectGraph(ctx context.Context, projectID string, maxNodes int) (*query.GraphData, error) {
	result, err := a.client.GetProjectGraph(ctx, projectID, maxNodes)
	if err != nil {
		return nil, err
	}
	return mapGraphData(result), nil
}

func (a *GraphBrowseAdapter) LayoutCommunities(ctx context.Context, projectID string) (*query.LayoutCommunitiesData, error) {
	result, err := a.client.GetLayoutCommunities(ctx, projectID)
	if err != nil {
		return nil, err
	}
	return mapLayoutCommunitiesData(result), nil
}

func (a *GraphBrowseAdapter) PackageGraph(ctx context.Context, projectID string) (*query.PackageGraphData, error) {
	result, err := a.client.GetPackageGraph(ctx, projectID)
	if err != nil {
		return nil, err
	}
	return mapPackageGraphData(result), nil
}

func (a *GraphBrowseAdapter) PackageStructure(ctx context.Context, projectID, packageName string) (*query.PackageStructureData, error) {
	result, err := a.client.GetPackageStructure(ctx, projectID, packageName)
	if err != nil {
		return nil, err
	}
	return mapPackageStructureData(result), nil
}

func (a *GraphBrowseAdapter) SubgraphByEntityIDs(ctx context.Context, projectID string, entityIDs []string) (*query.GraphData, error) {
	result, err := a.client.GetSubgraphByEntityIDs(ctx, projectID, entityIDs)
	if err != nil {
		return nil, err
	}
	return mapGraphData(result), nil
}

func (a *GraphBrowseAdapter) SubgraphByNames(ctx context.Context, projectID string, names []string) (*query.GraphData, error) {
	result, err := a.client.GetSubgraphByNames(ctx, projectID, names)
	if err != nil {
		return nil, err
	}
	return mapGraphData(result), nil
}

func (a *GraphBrowseAdapter) NeighborsByElementID(ctx context.Context, projectID string, elementIDs []string) (map[string][]string, error) {
	return a.client.GetNeighborEntitiesByElementID(ctx, projectID, elementIDs)
}

func (a *GraphBrowseAdapter) ResolveElementIDs(ctx context.Context, projectID string, elementIDs []string) (map[string]string, error) {
	return a.client.ResolveEntityElementIDs(ctx, projectID, elementIDs)
}

func (a *GraphBrowseAdapter) CommunityMembers(ctx context.Context, projectID, communityID string, limit int) (*query.GraphData, error) {
	result, err := a.client.GetCommunityMembers(ctx, projectID, communityID, limit)
	if err != nil {
		return nil, err
	}
	return mapGraphData(result), nil
}
