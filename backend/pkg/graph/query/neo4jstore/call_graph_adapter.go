package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// CallGraphAdapter satisfies query.CallGraphReader against Neo4j.
type CallGraphAdapter struct {
	client *neo4jclient.Client
}

func NewCallGraphAdapter(client *neo4jclient.Client) *CallGraphAdapter {
	return &CallGraphAdapter{client: client}
}

var _ query.CallGraphReader = (*CallGraphAdapter)(nil)

func (a *CallGraphAdapter) Callers(ctx context.Context, projectID, functionID string, maxDepth int) ([]query.CallerInfo, error) {
	callers, err := a.client.GetCallers(ctx, projectID, functionID, maxDepth)
	if err != nil {
		return nil, err
	}
	return mapCallerInfos(callers), nil
}

func (a *CallGraphAdapter) Callees(ctx context.Context, projectID, functionID string, maxDepth int) ([]query.CallerInfo, error) {
	callees, err := a.client.GetCallees(ctx, projectID, functionID, maxDepth)
	if err != nil {
		return nil, err
	}
	return mapCallerInfos(callees), nil
}

func (a *CallGraphAdapter) CallPath(ctx context.Context, projectID, fromID, toID string, maxDepth int) (*query.CallPath, error) {
	path, err := a.client.GetCallPath(ctx, projectID, fromID, toID, maxDepth)
	if err != nil {
		return nil, err
	}
	if path == nil {
		return nil, nil
	}
	return &query.CallPath{
		Found: path.Found,
		Path:  mapEntitySummaries(path.Path),
		Depth: path.Depth,
	}, nil
}

func (a *CallGraphAdapter) CallHotspots(ctx context.Context, projectID string, limit int) ([]query.HotspotEntry, error) {
	hotspots, err := a.client.GetCallHotspots(ctx, projectID, limit)
	if err != nil {
		return nil, err
	}
	return mapHotspotEntries(hotspots), nil
}

func mapCallerInfos(in []neo4jclient.CallerInfo) []query.CallerInfo {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.CallerInfo, 0, len(in))
	for _, item := range in {
		out = append(out, query.CallerInfo{
			ID:        item.ID,
			Name:      item.Name,
			Kind:      item.Kind,
			File:      item.File,
			StartLine: item.StartLine,
			Depth:     item.Depth,
		})
	}
	return out
}

func mapHotspotEntries(in []neo4jclient.HotspotEntry) []query.HotspotEntry {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.HotspotEntry, 0, len(in))
	for _, item := range in {
		out = append(out, query.HotspotEntry{
			ID:        item.ID,
			Name:      item.Name,
			File:      item.File,
			StartLine: item.StartLine,
			Count:     item.Count,
		})
	}
	return out
}
