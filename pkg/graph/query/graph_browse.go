package query

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// GraphBrowseReader is the legacy graph-browse seam: project graph, layout
// communities, package graph, and package internals. PackageStructure DTOs still
// live in pkg/graph/neo4j; graph/layout/package graph methods already use
// query-owned DTOs.
type GraphBrowseReader interface {
	ProjectGraph(ctx context.Context, projectID string, maxNodes int) (*GraphData, error)
	LayoutCommunities(ctx context.Context, projectID string) (*LayoutCommunitiesData, error)
	PackageGraph(ctx context.Context, projectID string) (*PackageGraphData, error)
	PackageStructure(ctx context.Context, projectID, packageName string) (*neo4jclient.PackageStructureData, error)
	SubgraphByEntityIDs(ctx context.Context, projectID string, entityIDs []string) (*GraphData, error)
	SubgraphByNames(ctx context.Context, projectID string, names []string) (*GraphData, error)
}

type PackageGraphData struct {
	Packages []PackageNodeData
	Edges    []PackageEdgeData
}

type PackageNodeData struct {
	ID             string
	Name           string
	QualifiedName  string
	EntityCount    int
	StructCount    int
	InterfaceCount int
	FunctionCount  int
	MethodCount    int
}

type PackageEdgeData struct {
	Source    string
	Target    string
	CallCount int
}

type LayoutCommunitiesData struct {
	LayoutVersion string
	Communities   []LayoutCommunityData
	Edges         []LayoutCommunityEdgeData
}

type LayoutCommunityData struct {
	ID             string
	X              float64
	Y              float64
	NodeCount      int
	InternalWeight float64
	ExternalWeight float64
}

type LayoutCommunityEdgeData struct {
	CommunityA    string
	CommunityB    string
	SemanticClass string
	EdgeCount     int
}
