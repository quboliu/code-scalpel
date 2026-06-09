package query

import (
	"context"
	"errors"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// ErrRawUnsupported is returned by adapters that deliberately refuse raw Cypher
// (e.g. the in-memory test adapter). It is the tripwire that keeps tests and
// backend-portable code off the escape hatch.
var ErrRawUnsupported = errors.New("query: raw Cypher not supported by this adapter")

// RawReader is the SINGLE, contained escape hatch for read-only raw Cypher — the
// long tail the typed seams (SearchReader/TraversalReader/InsightReader/CFGReader)
// don't cover (LLM-generated Cypher, MCP execute_cypher, ad-hoc QA). Routing every
// raw-Cypher caller through this one interface makes raw access greppable, gateable,
// and rejectable in tests; the production adapter is the only place that actually
// runs it (with read-only validation + project_id injection).
//
// It returns the existing CypherQueryResult DTO ({Columns, Rows, TotalRows}) so the
// QA-panel / broadcaster consumers that type-assert it keep working — the escape
// hatch is inherently Cypher/row-shaped, so reusing that plain DTO is intentional.
type RawReader interface {
	RawCypher(ctx context.Context, projectID, cypher string, maxRows int) (*neo4jclient.CypherQueryResult, error)
}
