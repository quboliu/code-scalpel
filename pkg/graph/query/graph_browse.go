package query

import (
	"context"
)

// GraphBrowseReader is the legacy graph-browse seam: project graph, layout
// communities, package graph, and package internals.
type GraphBrowseReader interface {
	ProjectGraph(ctx context.Context, projectID string, maxNodes int) (*GraphData, error)
	LayoutCommunities(ctx context.Context, projectID string) (*LayoutCommunitiesData, error)
	PackageGraph(ctx context.Context, projectID string) (*PackageGraphData, error)
	PackageStructure(ctx context.Context, projectID, packageName string) (*PackageStructureData, error)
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

type PackageStructureData struct {
	PackageName string
	Entities    []PackageEntityNodeData
	Edges       []PackageInternalEdgeData
}

type PackageEntityNodeData struct {
	ID          string
	Name        string
	Type        string
	MethodCount int
	InCalls     int
	OutCalls    int
}

type PackageInternalEdgeData struct {
	Source string
	Target string
	Type   string
	Count  int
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
