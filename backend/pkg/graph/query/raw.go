package query

import (
	"context"
	"errors"
)

// ErrRawUnsupported is returned by adapters that deliberately refuse raw Cypher
// (e.g. the in-memory test adapter). It is the tripwire that keeps tests and
// backend-portable code off the escape hatch.
var ErrRawUnsupported = errors.New("query: raw Cypher not supported by this adapter")

// CypherQueryResult holds the row-shaped result of a read-only Cypher query.
// Raw Cypher remains the contained escape hatch, but the DTO belongs to the
// query seam so API/agent callers do not depend on the Neo4j client package.
type CypherQueryResult struct {
	Columns   []string `json:"columns"`
	Rows      [][]any  `json:"rows"`
	TotalRows int      `json:"total_rows"`
}

// RawReader is the SINGLE, contained escape hatch for read-only raw Cypher — the
// long tail the typed seams (SearchReader/TraversalReader/InsightReader/CFGReader)
// don't cover (LLM-generated Cypher, MCP execute_cypher, ad-hoc QA). Routing every
// raw-Cypher caller through this one interface makes raw access greppable, gateable,
// and rejectable in tests; the production adapter is the only place that actually
// runs it (with read-only validation + project_id injection).
type RawReader interface {
	RawCypher(ctx context.Context, projectID, cypher string, maxRows int) (*CypherQueryResult, error)
}
