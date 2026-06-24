package query

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// GraphBrowseReader is the legacy graph-browse seam: project graph, layout
// communities, package graph, and package internals. Package/layout DTOs still
// live in pkg/graph/neo4j; the basic graph methods already use query-owned DTOs.
type GraphBrowseReader interface {
	ProjectGraph(ctx context.Context, projectID string, maxNodes int) (*GraphData, error)
	LayoutCommunities(ctx context.Context, projectID string) (*neo4jclient.LayoutCommunitiesData, error)
	PackageGraph(ctx context.Context, projectID string) (*neo4jclient.PackageGraphData, error)
	PackageStructure(ctx context.Context, projectID, packageName string) (*neo4jclient.PackageStructureData, error)
	SubgraphByEntityIDs(ctx context.Context, projectID string, entityIDs []string) (*GraphData, error)
	SubgraphByNames(ctx context.Context, projectID string, names []string) (*GraphData, error)
}
