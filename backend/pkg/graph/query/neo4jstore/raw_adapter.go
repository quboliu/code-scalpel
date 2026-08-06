package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// RawAdapter satisfies query.RawReader against Neo4j. It is the ONLY place
// ExecuteCypherQuery is invoked after slice S-4 — read-only validation +
// project_id injection live inside that client method, so the escape hatch has a
// single audited doorway.
type RawAdapter struct {
	client *neo4jclient.Client
}

func NewRawAdapter(client *neo4jclient.Client) *RawAdapter {
	return &RawAdapter{client: client}
}

var _ query.RawReader = (*RawAdapter)(nil)

func (a *RawAdapter) RawCypher(ctx context.Context, projectID, cypher string, maxRows int) (*query.CypherQueryResult, error) {
	result, err := a.client.ExecuteCypherQuery(ctx, projectID, cypher, maxRows)
	if err != nil {
		return nil, err
	}
	return mapCypherQueryResult(result), nil
}

func mapCypherQueryResult(in *neo4jclient.CypherQueryResult) *query.CypherQueryResult {
	if in == nil {
		return nil
	}
	return &query.CypherQueryResult{
		Columns:   in.Columns,
		Rows:      in.Rows,
		TotalRows: in.TotalRows,
	}
}
