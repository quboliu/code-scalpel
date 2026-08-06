package query

import "context"

// CFGBlockRow is one basic block of a function's control-flow graph.
type CFGBlockRow struct {
	ID         string
	Name       string
	Comment    string
	IsEntry    bool
	IsExit     bool
	Complexity int
}

// CFGEdgeRow is one control-flow edge between basic blocks. RelType is the raw
// edge kind (CFG_NEXT / CFG_TRUE / CFG_FALSE).
type CFGEdgeRow struct {
	Source  string
	Target  string
	RelType string
}

// CFGData is a function's control-flow graph: its blocks and edges.
type CFGData struct {
	Blocks []CFGBlockRow
	Edges  []CFGEdgeRow
}

// CFGReader is the control-flow-graph seam (slice S-3). Read-only and
// project-scoped; functionID is a bound query parameter (NOT interpolated into
// Cypher — this seam exists to kill the fmt.Sprintf-into-Cypher in the HTTP service).
type CFGReader interface {
	FunctionCFG(ctx context.Context, projectID, functionID string) (CFGData, error)
}
