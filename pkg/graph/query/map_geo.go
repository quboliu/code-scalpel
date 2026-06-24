package query

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

type ProjectSymbol struct {
	ID        string
	File      string
	Kind      string
	Name      string
	StartLine int
	EndLine   int
}

type SymbolRelationEdge struct {
	Source string
	Target string
	Type   string
}

// MapGeoFacts is the read-model fact bundle needed to derive Map GeoJSON. Layout
// is required; symbols/relations/membership are optional enrichment facts and may
// be nil when the adapter deliberately degrades non-critical reads.
type MapGeoFacts struct {
	Layout        *layout.Result
	SymbolsByFile map[string][]ProjectSymbol
	RelEdges      []SymbolRelationEdge
	Membership    map[string]string
}

// MapGeoReader is the MapLibre Graph View Variant read seam. It separates the
// cheap version check used for cache validation from the heavier fact bundle read.
type MapGeoReader interface {
	LatestMapGeoVersion(ctx context.Context, projectID string) (string, error)
	ReadMapGeoFacts(ctx context.Context, projectID string) (MapGeoFacts, error)
}
