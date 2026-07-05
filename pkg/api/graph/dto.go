// Package graph provides graph query handlers.
package graph

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
)

// GraphResponse represents graph data in API responses.
type GraphResponse struct {
	Nodes         []GraphNode `json:"nodes"`
	Edges         []GraphEdge `json:"edges"`
	TotalNodes    int         `json:"total_nodes"`
	TotalEdges    int         `json:"total_edges"`
	GraphVersion  string      `json:"graph_version"`
	LayoutVersion string      `json:"layout_version"`
}

// GraphNode is the public graph node DTO. Layout fields are promoted from
// Neo4j properties so clients do not need to inspect storage-specific keys.
type GraphNode struct {
	ID            string         `json:"id"`
	Type          string         `json:"type"`
	Name          string         `json:"name"`
	Properties    map[string]any `json:"properties,omitempty"`
	LayoutX       *float64       `json:"layout_x"`
	LayoutY       *float64       `json:"layout_y"`
	CommunityID   string         `json:"community_id"`
	LayoutVersion string         `json:"layout_version"`
}

// GraphEdge is the public graph edge DTO.
type GraphEdge struct {
	Source     string         `json:"source"`
	Target     string         `json:"target"`
	Type       string         `json:"type"`
	Properties map[string]any `json:"properties,omitempty"`
}

// LayoutCommunitiesResponse is the L1 deterministic-map response derived from
// LayoutCommunity nodes and aggregate relationships.
type LayoutCommunitiesResponse struct {
	GraphVersion   string                `json:"graph_version"`
	LayoutVersion  string                `json:"layout_version"`
	Communities    []LayoutCommunity     `json:"communities"`
	CommunityEdges []LayoutCommunityEdge `json:"community_edges"`
}

type LayoutRebuildStatus string

const (
	LayoutRebuildStarted        LayoutRebuildStatus = "started"
	LayoutRebuildAlreadyRunning LayoutRebuildStatus = "already_running"
)

type LayoutRebuildResponse struct {
	Status LayoutRebuildStatus `json:"status"`
}

type LayoutCommunity struct {
	ID             string  `json:"id"`
	X              float64 `json:"x"`
	Y              float64 `json:"y"`
	NodeCount      int     `json:"node_count"`
	InternalWeight float64 `json:"internal_weight"`
	ExternalWeight float64 `json:"external_weight"`
}

type LayoutCommunityEdge struct {
	CommunityA    string `json:"community_a"`
	CommunityB    string `json:"community_b"`
	SemanticClass string `json:"semantic_class"`
	EdgeCount     int    `json:"edge_count"`
}

// GraphInsightsResponse represents project-level graph insights.
type GraphInsightsResponse struct {
	Summary           GraphInsightsSummary `json:"summary"`
	HotLibraries      []GraphHotspotItem   `json:"hot_libraries"`
	HotPackages       []GraphHotspotItem   `json:"hot_packages"`
	HotFiles          []GraphHotspotItem   `json:"hot_files"`
	HotFunctions      []GraphHotspotItem   `json:"hot_functions"`
	CrossPackageCalls []GraphCallPairItem  `json:"cross_package_calls"`
	EntryFunctions    []GraphHotspotItem   `json:"entry_functions"`
	CyclicPackages    []GraphCycleItem     `json:"cyclic_packages"`
}

// GraphInsightsSummary stores coarse project-level counts.
type GraphInsightsSummary struct {
	Packages   int `json:"packages"`
	Functions  int `json:"functions"`
	Methods    int `json:"methods"`
	Calls      int `json:"calls"`
	References int `json:"references"`
	Reads      int `json:"reads"`
	Writes     int `json:"writes"`
}

// GraphHotspotItem is a ranked hotspot entry derived from graph data.
type GraphHotspotItem struct {
	ID            string `json:"id,omitempty"`
	Name          string `json:"name"`
	QualifiedName string `json:"qualified_name,omitempty"`
	File          string `json:"file,omitempty"`
	NodeType      string `json:"node_type,omitempty"`
	EntityCount   int    `json:"entity_count"`
	IncomingCalls int    `json:"incoming_calls"`
	OutgoingCalls int    `json:"outgoing_calls"`
	References    int    `json:"references"`
	Score         int    `json:"score"`
}

// GraphCallPairItem represents a ranked cross-group call pair.
type GraphCallPairItem struct {
	Source string `json:"source"`
	Target string `json:"target"`
	Calls  int    `json:"calls"`
	Score  int    `json:"score"`
}

// GraphCycleItem represents a bidirectional package dependency pair.
type GraphCycleItem struct {
	Left       string `json:"left"`
	Right      string `json:"right"`
	CallsLeft  int    `json:"calls_left"`
	CallsRight int    `json:"calls_right"`
	Score      int    `json:"score"`
}

// GraphInsightDrilldownResponse represents click-through insight detail.
type GraphInsightDrilldownResponse struct {
	Kind     string               `json:"kind"`
	Title    string               `json:"title"`
	Subtitle string               `json:"subtitle,omitempty"`
	Outgoing []GraphDrilldownLink `json:"outgoing"`
	Incoming []GraphDrilldownLink `json:"incoming"`
}

// GraphDrilldownLink represents an incoming or outgoing related item.
type GraphDrilldownLink struct {
	ID            string `json:"id,omitempty"`
	Name          string `json:"name"`
	QualifiedName string `json:"qualified_name,omitempty"`
	File          string `json:"file,omitempty"`
	NodeType      string `json:"node_type,omitempty"`
	Calls         int    `json:"calls"`
}

// --- Catalog DTOs ---

// CatalogSummaryResponse returns per-type entity counts for a project.
type CatalogSummaryResponse struct {
	Counts []CatalogTypeCount `json:"counts"`
	Total  int                `json:"total"`
}

// CatalogTypeCount is a single type → count pair.
type CatalogTypeCount struct {
	Type  string `json:"type"`
	Count int    `json:"count"`
}

// CatalogEntitiesResponse returns a paginated list of entities of a given type.
type CatalogEntitiesResponse struct {
	Type     string          `json:"type"`
	Items    []CatalogEntity `json:"items"`
	Total    int             `json:"total"`
	Page     int             `json:"page"`
	PageSize int             `json:"page_size"`
}

// CatalogEntity is a single entity row in the catalog table.
type CatalogEntity struct {
	ElementID     string         `json:"element_id"`
	Name          string         `json:"name"`
	QualifiedName string         `json:"qualified_name"`
	File          string         `json:"file"`
	StartLine     int            `json:"start_line"`
	EndLine       int            `json:"end_line"`
	Properties    map[string]any `json:"properties,omitempty"`
}

// EntityRelationsResponse returns an entity and its relationships.
type EntityRelationsResponse struct {
	Entity    CatalogEntityDetail `json:"entity"`
	Relations []EntityRelation    `json:"relations"`
}

// CatalogEntityDetail includes type information for the entity header.
type CatalogEntityDetail struct {
	ElementID     string         `json:"element_id"`
	Name          string         `json:"name"`
	QualifiedName string         `json:"qualified_name"`
	Type          string         `json:"type"`
	File          string         `json:"file"`
	StartLine     int            `json:"start_line"`
	EndLine       int            `json:"end_line"`
	Properties    map[string]any `json:"properties,omitempty"`
}

// EntityRelation is a single relationship row.
type EntityRelation struct {
	Direction           string `json:"direction"`
	RelationType        string `json:"relation_type"`
	TargetElementID     string `json:"target_element_id"`
	TargetName          string `json:"target_name"`
	TargetQualifiedName string `json:"target_qualified_name"`
	TargetType          string `json:"target_type"`
	TargetFile          string `json:"target_file"`
}

// --- Graph Explorer DTOs ---

// GraphNeighborsResponse returns a filtered 1-hop expansion around one or more nodes.
type GraphNeighborsResponse struct {
	Nodes     []GraphNode `json:"nodes"`
	Edges     []GraphEdge `json:"edges"`
	Truncated bool        `json:"truncated"`
}

// GraphSubgraphResponse returns the induced subgraph for a bounded node set.
type GraphSubgraphResponse struct {
	Nodes []GraphNode `json:"nodes"`
	Edges []GraphEdge `json:"edges"`
}

// GraphAllPathsResponse returns bounded paths between two entities.
type GraphAllPathsResponse struct {
	Paths     []GraphPath `json:"paths"`
	Truncated bool        `json:"truncated"`
}

// GraphPath is one path through the graph explorer API.
type GraphPath struct {
	Nodes     []GraphPathNode `json:"nodes"`
	EdgeTypes []string        `json:"edge_types"`
	Depth     int             `json:"depth"`
}

// GraphPathNode is a lightweight node inside a path response.
type GraphPathNode struct {
	ID            string `json:"id"`
	ElementID     string `json:"element_id"`
	Name          string `json:"name"`
	Type          string `json:"type"`
	QualifiedName string `json:"qualified_name"`
}

// GraphSchemaResponse is the public shape for graph schema introspection.
type GraphSchemaResponse struct {
	Labels            []GraphSchemaCount `json:"labels"`
	RelationshipTypes []GraphSchemaCount `json:"relationship_types"`
	PropertyKeys      []string           `json:"property_keys"`
}

// GraphSchemaCount is a name/count pair for labels and relationship types.
type GraphSchemaCount struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
}

// GraphStatisticsResponse returns project-wide graph counts plus derived metrics.
type GraphStatisticsResponse struct {
	TotalNodes  int              `json:"total_nodes"`
	TotalEdges  int              `json:"total_edges"`
	NodesByType []GraphTypeCount `json:"nodes_by_type"`
	EdgesByType []GraphTypeCount `json:"edges_by_type"`
	Density     float64          `json:"density"`
	AvgDegree   float64          `json:"avg_degree"`
}

// GraphTypeCount is a type/count pair for graph statistics distributions.
type GraphTypeCount struct {
	Type  string `json:"type"`
	Count int    `json:"count"`
}

// GraphSearchResponse returns entity search hits in a catalog-like shape.
type GraphSearchResponse struct {
	Items []GraphSearchItem `json:"items"`
	Total int               `json:"total"`
}

// GraphSearchItem is one graph explorer search result.
type GraphSearchItem struct {
	ElementID     string `json:"element_id"`
	Name          string `json:"name"`
	QualifiedName string `json:"qualified_name"`
	Type          string `json:"type"`
	File          string `json:"file"`
	StartLine     int    `json:"start_line"`
}

// --- Query & QA DTOs ---

// CypherQueryRequest is the request body for executing a Cypher query.
type CypherQueryRequest struct {
	Cypher string `json:"cypher" binding:"required"`
}

// CypherQueryResponse is the response for a Cypher query execution.
type CypherQueryResponse struct {
	Columns   []string `json:"columns"`
	Rows      [][]any  `json:"rows"`
	TotalRows int      `json:"total_rows"`
	Cypher    string   `json:"cypher"`
}

// QAMessage represents a single message in a conversation history.
type QAMessage struct {
	Role    string `json:"role"` // "user" or "assistant"
	Content string `json:"content"`
}

// QARequest is the request body for LLM Q&A.
type QARequest struct {
	Question string      `json:"question" binding:"required"`
	History  []QAMessage `json:"history,omitempty"`
	// ConversationID carries the per-thread conversation UUID for the unified-loop
	// QA path (ADR 0016 §五, task step 2). Empty on the first turn — the backend
	// then mints one and echoes it via the SSE `conversation` event for the client
	// to round-trip. Ignored by the legacy rag.AgentQAPipeline path.
	ConversationID string `json:"conversation_id,omitempty"`
}

// QAResponse is the response for LLM Q&A.
type QAResponse struct {
	Answer         string                `json:"answer"`
	Cypher         string                `json:"cypher"`
	ConversationID string                `json:"conversation_id,omitempty"`
	Columns        []string              `json:"columns,omitempty"`
	Rows           [][]any               `json:"rows,omitempty"`
	TotalRows      int                   `json:"total_rows"`
	Error          string                `json:"error,omitempty"`
	Sources        []QASource            `json:"sources,omitempty"`
	Pipeline       *rag.PipelineMetadata `json:"pipeline,omitempty"`
	Graph          *QAGraphData          `json:"graph,omitempty"`
}

// QAGraphData contains graph nodes and edges extracted from QA query results,
// enabling the frontend to render an interactive subgraph alongside the text answer.
type QAGraphData struct {
	Nodes []query.GraphNode `json:"nodes"`
	Edges []query.GraphEdge `json:"edges"`
}

// QASource represents a retrieved code entity used as context for the QA answer.
type QASource struct {
	Name          string  `json:"name"`
	QualifiedName string  `json:"qualified_name"`
	EntityType    string  `json:"entity_type"`
	File          string  `json:"file"`
	StartLine     int     `json:"start_line"`
	EndLine       int     `json:"end_line"`
	Score         float64 `json:"score"`
	Source        string  `json:"source"`
}

// --- File Graph DTOs ---

// FileGraphResponse is the response for a file-scoped graph query.
type FileGraphResponse struct {
	Nodes         []query.FileGraphNode `json:"nodes"`
	Edges         []query.FileGraphEdge `json:"edges"`
	FilePath      string                `json:"file_path"`
	InternalCount int                   `json:"internal_count"`
	ExternalCount int                   `json:"external_count"`
	Truncated     bool                  `json:"truncated"`
}

// --- CFG DTOs ---

// CFGResponse is the response for a function CFG query.
type CFGResponse struct {
	FunctionID   string     `json:"function_id"`
	FunctionName string     `json:"function_name"`
	Blocks       []CFGBlock `json:"blocks"`
	Edges        []CFGEdge  `json:"edges"`
	Complexity   int        `json:"complexity"`
}

// CFGBlock represents a basic block in the CFG.
type CFGBlock struct {
	ID      string `json:"id"`
	Index   int    `json:"index"`
	Comment string `json:"comment"`
	IsEntry bool   `json:"is_entry"`
	IsExit  bool   `json:"is_exit"`
}

// CFGEdge represents an edge in the CFG.
type CFGEdge struct {
	Source     string `json:"source"`
	Target     string `json:"target"`
	BranchType string `json:"branch_type"` // next, true, false
}

// --- Package Graph DTOs ---

// PackageGraphResponse is the response for the package-level graph view.
type PackageGraphResponse struct {
	Packages []PackageNode `json:"packages"`
	Edges    []PackageEdge `json:"edges"`
}

// PackageNode represents a package in the package-level graph.
type PackageNode struct {
	ID             string `json:"id"`
	Name           string `json:"name"`
	QualifiedName  string `json:"qualified_name"`
	EntityCount    int    `json:"entity_count"`
	StructCount    int    `json:"struct_count"`
	InterfaceCount int    `json:"interface_count"`
	FunctionCount  int    `json:"function_count"`
	MethodCount    int    `json:"method_count"`
}

// PackageEdge represents an aggregated call relationship between packages.
type PackageEdge struct {
	Source    string `json:"source"`
	Target    string `json:"target"`
	CallCount int    `json:"call_count"`
}

// PackageStructureResponse is the response for a package's internal structure.
type PackageStructureResponse struct {
	PackageName string                `json:"package_name"`
	Entities    []PackageEntityNode   `json:"entities"`
	Edges       []PackageInternalEdge `json:"edges"`
}

// PackageEntityNode represents an entity within a package.
type PackageEntityNode struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Type        string `json:"type"`
	MethodCount int    `json:"method_count"`
	InCalls     int    `json:"in_calls"`
	OutCalls    int    `json:"out_calls"`
}

// PackageInternalEdge represents an internal relationship within a package.
type PackageInternalEdge struct {
	Source string `json:"source"`
	Target string `json:"target"`
	Type   string `json:"type"`
	Count  int    `json:"count"`
}

// --- Graph Explain DTOs ---

// ExplainRequest is the request body for graph explanation.
type ExplainRequest struct {
	Nodes  []ExplainNode `json:"nodes"`
	Edges  []ExplainEdge `json:"edges"`
	Locale string        `json:"locale,omitempty"`
}

// ExplainNode is a simplified node for the explain prompt.
type ExplainNode struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Type    string `json:"type"`
	Package string `json:"package,omitempty"`
}

// ExplainEdge is a simplified edge for the explain prompt.
type ExplainEdge struct {
	Source string `json:"source"`
	Target string `json:"target"`
	Type   string `json:"type"`
}

// GraphMapInsightRequest asks the backend to lazily generate or read a cached
// explanation for an entity clicked in the MapLibre city map.
type GraphMapInsightRequest struct {
	Kind    string          `json:"kind" binding:"required,oneof=package file symbol"`
	Key     string          `json:"key" binding:"required"`
	Title   string          `json:"title,omitempty"`
	Context json.RawMessage `json:"context,omitempty"`
	Refresh bool            `json:"refresh,omitempty"`
}

type GraphMapInsightResponse struct {
	Kind        string `json:"kind"`
	Key         string `json:"key"`
	Title       string `json:"title,omitempty"`
	Answer      string `json:"answer"`
	Source      string `json:"source"`
	Model       string `json:"model,omitempty"`
	Cached      bool   `json:"cached"`
	ContextHash string `json:"context_hash"`
	GeneratedAt string `json:"generated_at,omitempty"`
	Error       string `json:"error,omitempty"`
}

// ErrorResponse represents an error response.
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}
