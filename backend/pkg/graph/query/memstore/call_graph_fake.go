package memstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

type CallersCall struct {
	ProjectID  string
	FunctionID string
	MaxDepth   int
}

type CalleesCall struct {
	ProjectID  string
	FunctionID string
	MaxDepth   int
}

type CallPathCall struct {
	ProjectID string
	FromID    string
	ToID      string
	MaxDepth  int
}

type CallHotspotsCall struct {
	ProjectID string
	Limit     int
}

// CallGraphFake is a scriptable in-memory query.CallGraphReader for tool tests.
type CallGraphFake struct {
	CallersFunc      func(context.Context, string, string, int) ([]query.CallerInfo, error)
	CalleesFunc      func(context.Context, string, string, int) ([]query.CallerInfo, error)
	CallPathFunc     func(context.Context, string, string, string, int) (*query.CallPath, error)
	CallHotspotsFunc func(context.Context, string, int) ([]query.HotspotEntry, error)
	CallersCalls     []CallersCall
	CalleesCalls     []CalleesCall
	CallPathCalls    []CallPathCall
	CallHotspotCalls []CallHotspotsCall
}

var _ query.CallGraphReader = (*CallGraphFake)(nil)

func (f *CallGraphFake) Callers(ctx context.Context, projectID, functionID string, maxDepth int) ([]query.CallerInfo, error) {
	if f != nil {
		f.CallersCalls = append(f.CallersCalls, CallersCall{ProjectID: projectID, FunctionID: functionID, MaxDepth: maxDepth})
		if f.CallersFunc != nil {
			return f.CallersFunc(ctx, projectID, functionID, maxDepth)
		}
	}
	return nil, nil
}

func (f *CallGraphFake) Callees(ctx context.Context, projectID, functionID string, maxDepth int) ([]query.CallerInfo, error) {
	if f != nil {
		f.CalleesCalls = append(f.CalleesCalls, CalleesCall{ProjectID: projectID, FunctionID: functionID, MaxDepth: maxDepth})
		if f.CalleesFunc != nil {
			return f.CalleesFunc(ctx, projectID, functionID, maxDepth)
		}
	}
	return nil, nil
}

func (f *CallGraphFake) CallPath(ctx context.Context, projectID, fromID, toID string, maxDepth int) (*query.CallPath, error) {
	if f != nil {
		f.CallPathCalls = append(f.CallPathCalls, CallPathCall{ProjectID: projectID, FromID: fromID, ToID: toID, MaxDepth: maxDepth})
		if f.CallPathFunc != nil {
			return f.CallPathFunc(ctx, projectID, fromID, toID, maxDepth)
		}
	}
	return nil, nil
}

func (f *CallGraphFake) CallHotspots(ctx context.Context, projectID string, limit int) ([]query.HotspotEntry, error) {
	if f != nil {
		f.CallHotspotCalls = append(f.CallHotspotCalls, CallHotspotsCall{ProjectID: projectID, Limit: limit})
		if f.CallHotspotsFunc != nil {
			return f.CallHotspotsFunc(ctx, projectID, limit)
		}
	}
	return nil, nil
}
