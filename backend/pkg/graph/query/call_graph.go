package query

import "context"

// CallerInfo describes one node reached by a call-chain query.
type CallerInfo struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Kind      string `json:"kind"`
	File      string `json:"file,omitempty"`
	StartLine int    `json:"start_line,omitempty"`
	Depth     int    `json:"depth"`
}

// CallPath is the shortest call path between two functions.
type CallPath struct {
	Found bool            `json:"found"`
	Path  []EntitySummary `json:"path"`
	Depth int             `json:"depth"`
}

// HotspotEntry is a function ranked by incoming call count.
type HotspotEntry struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	File      string `json:"file,omitempty"`
	StartLine int    `json:"start_line,omitempty"`
	Count     int    `json:"count"`
}

// CallGraphReader is the CALLS graph seam used by Agent graph tools.
type CallGraphReader interface {
	Callers(ctx context.Context, projectID, functionID string, maxDepth int) ([]CallerInfo, error)
	Callees(ctx context.Context, projectID, functionID string, maxDepth int) ([]CallerInfo, error)
	CallPath(ctx context.Context, projectID, fromID, toID string, maxDepth int) (*CallPath, error)
	CallHotspots(ctx context.Context, projectID string, limit int) ([]HotspotEntry, error)
}
