package neo4jstore

import (
	"context"
	"time"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// AnalysisAdapter satisfies query.AnalysisReader against Neo4j.
type AnalysisAdapter struct {
	client *neo4jclient.Client
}

func NewAnalysisAdapter(client *neo4jclient.Client) *AnalysisAdapter {
	return &AnalysisAdapter{client: client}
}

var _ query.AnalysisReader = (*AnalysisAdapter)(nil)

func (a *AnalysisAdapter) DetectWriteConflicts(ctx context.Context, projectID string) ([]neo4jclient.WriteConflict, error) {
	return a.client.DetectWriteConflicts(ctx, projectID)
}

func (a *AnalysisAdapter) GetComplexityReport(ctx context.Context, projectID string, minComplexity, limit int) ([]neo4jclient.HotspotEntry, error) {
	return a.client.GetComplexityReport(ctx, projectID, minComplexity, limit)
}

func (a *AnalysisAdapter) DetectDeadCode(ctx context.Context, projectID string, excludePatterns []string) ([]neo4jclient.EntitySummary, error) {
	return a.client.DetectDeadCode(ctx, projectID, excludePatterns)
}

func (a *AnalysisAdapter) GetGoroutineLaunches(ctx context.Context, projectID string) ([]neo4jclient.GoroutineLaunch, error) {
	return a.client.GetGoroutineLaunches(ctx, projectID)
}

func (a *AnalysisAdapter) ListSnapshots(ctx context.Context, projectID string) ([]neo4jclient.Snapshot, error) {
	return a.client.ListSnapshots(ctx, projectID)
}

func (a *AnalysisAdapter) GetSnapshotDiff(ctx context.Context, projectID string, oldTime, newTime time.Time) (*neo4jclient.SnapshotDiff, error) {
	return a.client.GetSnapshotDiff(ctx, projectID, oldTime, newTime)
}
