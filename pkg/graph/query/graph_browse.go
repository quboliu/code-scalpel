package query

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// GraphBrowseReader is the legacy graph-browse seam: project graph, layout
// communities, package graph, and package internals. DTOs still live in
// pkg/graph/neo4j while this slice removes direct *neo4j.Client knowledge from
// Graph HTTP service.
type GraphBrowseReader interface {
	ProjectGraph(ctx context.Context, projectID string, maxNodes int) (*neo4jclient.GraphData, error)
	LayoutCommunities(ctx context.Context, projectID string) (*neo4jclient.LayoutCommunitiesData, error)
	PackageGraph(ctx context.Context, projectID string) (*neo4jclient.PackageGraphData, error)
	PackageStructure(ctx context.Context, projectID, packageName string) (*neo4jclient.PackageStructureData, error)
	SubgraphByEntityIDs(ctx context.Context, projectID string, entityIDs []string) (*neo4jclient.GraphData, error)
	SubgraphByNames(ctx context.Context, projectID string, names []string) (*neo4jclient.GraphData, error)
}
