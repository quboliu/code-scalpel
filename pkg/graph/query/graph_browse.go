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
	// NeighborsByElementID expands 1-hop neighbors keyed by Neo4j elementId — the
	// namespace this seam already speaks (SubgraphByEntityIDs). It exists for the
	// REST explorer; the property-id sibling lives on SearchReader for RAG.
	NeighborsByElementID(ctx context.Context, projectID string, elementIDs []string) (map[string][]string, error)
	// ResolveElementIDs maps elementIds to each entity's traversal key (property
	// `id`, else qualified_name) for bridging into property-namespace seams such
	// as TraversalReader.FindAllPaths. Unknown elementIds are absent from the map.
	ResolveElementIDs(ctx context.Context, projectID string, elementIDs []string) (map[string]string, error)
	// CommunityMembers returns the top-degree members of a layout community plus
	// the edges among them (elementId namespace) — explorer drill-down from the
	// community overview.
	CommunityMembers(ctx context.Context, projectID, communityID string, limit int) (*GraphData, error)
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
