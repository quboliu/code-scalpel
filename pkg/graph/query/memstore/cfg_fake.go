package memstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// CFGFake is an in-memory query.CFGReader. Tests seed control-flow data per
// (project, functionID) and assert how callers shape CFG responses — no Neo4j.
type CFGFake struct {
	Data map[string]map[string]query.CFGData
}

var _ query.CFGReader = (*CFGFake)(nil)

func (f *CFGFake) FunctionCFG(_ context.Context, projectID, functionID string) (query.CFGData, error) {
	byFunction := f.Data[projectID]
	if byFunction == nil {
		return query.CFGData{}, nil
	}
	return byFunction[functionID], nil
}
