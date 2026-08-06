package query

import (
	"context"
)

// TypeCount is a count of nodes or edges of one kind.
type TypeCount struct {
	Type  string
	Count int
}

// GraphStats are project-wide knowledge-graph counts: totals plus per-kind
// breakdowns for nodes and edges. Derived metrics (density, average degree) are
// presentation concerns computed by callers, not stored here.
type GraphStats struct {
	TotalNodes  int
	TotalEdges  int
	NodesByType []TypeCount
	EdgesByType []TypeCount
}

// GraphInsights stores project-level hotspot analytics derived from graph data.
type GraphInsights struct {
	Summary           GraphInsightsSummary
	HotLibraries      []HotspotItem
	HotPackages       []HotspotItem
	HotFiles          []HotspotItem
	HotFunctions      []HotspotItem
	CrossPackageCalls []CallPairItem
	EntryFunctions    []HotspotItem
	CyclicPackages    []CycleItem
}

type GraphInsightsSummary struct {
	Packages   int
	Functions  int
	Methods    int
	Calls      int
	References int
	Reads      int
	Writes     int
}

type HotspotItem struct {
	ID            string
	Name          string
	QualifiedName string
	File          string
	NodeType      string
	EntityCount   int
	IncomingCalls int
	OutgoingCalls int
	References    int
	Score         int
}

type CallPairItem struct {
	Source string
	Target string
	Calls  int
	Score  int
}

type CycleItem struct {
	Left       string
	Right      string
	CallsLeft  int
	CallsRight int
	Score      int
}

type InsightSelector struct {
	Kind   string
	ID     string
	Key    string
	Target string
}

type InsightDrilldown struct {
	Kind     string
	Title    string
	Subtitle string
	Outgoing []DrilldownLink
	Incoming []DrilldownLink
}

type DrilldownLink struct {
	ID            string
	Name          string
	QualifiedName string
	File          string
	NodeType      string
	Calls         int
}

// InsightReader is the aggregate-insight seam (slice S-2). Read-only,
// project-scoped (projectID required; scoping inside the adapter).
type InsightReader interface {
	GraphStatistics(ctx context.Context, projectID string) (GraphStats, error)
	ProjectInsights(ctx context.Context, projectID string, limit int) (*GraphInsights, error)
	InsightDrilldown(ctx context.Context, projectID string, selector InsightSelector, limit int) (*InsightDrilldown, error)
}
