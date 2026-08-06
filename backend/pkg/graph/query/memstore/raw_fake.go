package memstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// RawFake refuses raw Cypher (query.ErrRawUnsupported). Wiring it in tests forces
// code under test off the escape hatch and onto the typed seams — the deliberate
// tripwire described on query.RawReader.
type RawFake struct{}

var _ query.RawReader = RawFake{}

func (RawFake) RawCypher(_ context.Context, _ string, _ string, _ int) (*query.CypherQueryResult, error) {
	return nil, query.ErrRawUnsupported
}
