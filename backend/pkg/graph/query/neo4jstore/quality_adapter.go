package neo4jstore

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// QualityAdapter satisfies query.QualityReader against Neo4j.
type QualityAdapter struct {
	client *neo4jclient.Client
}

func NewQualityAdapter(client *neo4jclient.Client) *QualityAdapter {
	return &QualityAdapter{client: client}
}

var _ query.QualityReader = (*QualityAdapter)(nil)

func (a *QualityAdapter) WriteConflicts(ctx context.Context, projectID string) ([]query.WriteConflict, error) {
	conflicts, err := a.client.DetectWriteConflicts(ctx, projectID)
	if err != nil {
		return nil, err
	}
	return mapWriteConflicts(conflicts), nil
}

func (a *QualityAdapter) ComplexityReport(ctx context.Context, projectID string, minComplexity, limit int) ([]query.HotspotEntry, error) {
	entries, err := a.client.GetComplexityReport(ctx, projectID, minComplexity, limit)
	if err != nil {
		return nil, err
	}
	return mapHotspotEntries(entries), nil
}

func (a *QualityAdapter) DeadCode(ctx context.Context, projectID string, excludePatterns []string) ([]query.EntitySummary, error) {
	entities, err := a.client.DetectDeadCode(ctx, projectID, excludePatterns)
	if err != nil {
		return nil, err
	}
	return mapEntitySummaries(entities), nil
}

func (a *QualityAdapter) GoroutineLaunches(ctx context.Context, projectID string) ([]query.GoroutineLaunch, error) {
	launches, err := a.client.GetGoroutineLaunches(ctx, projectID)
	if err != nil {
		return nil, err
	}
	return mapGoroutineLaunches(launches), nil
}

func mapWriteConflicts(in []neo4jclient.WriteConflict) []query.WriteConflict {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.WriteConflict, 0, len(in))
	for _, item := range in {
		out = append(out, query.WriteConflict{
			FieldID:   item.FieldID,
			FieldName: item.FieldName,
			Writers:   append([]string(nil), item.Writers...),
		})
	}
	return out
}

func mapGoroutineLaunches(in []neo4jclient.GoroutineLaunch) []query.GoroutineLaunch {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.GoroutineLaunch, 0, len(in))
	for _, item := range in {
		out = append(out, query.GoroutineLaunch{
			LauncherID:   item.LauncherID,
			LauncherName: item.LauncherName,
			TargetID:     item.TargetID,
			TargetName:   item.TargetName,
			File:         item.File,
			StartLine:    item.StartLine,
		})
	}
	return out
}
