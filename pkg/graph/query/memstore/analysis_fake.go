package memstore

import (
	"context"
	"time"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// AnalysisFake is a scriptable in-memory query.AnalysisReader for route tests.
type AnalysisFake struct {
	DetectWriteConflictsFunc func(context.Context, string) ([]neo4jclient.WriteConflict, error)
	GetComplexityReportFunc  func(context.Context, string, int, int) ([]neo4jclient.HotspotEntry, error)
	DetectDeadCodeFunc       func(context.Context, string, []string) ([]neo4jclient.EntitySummary, error)
	GetGoroutineLaunchesFunc func(context.Context, string) ([]neo4jclient.GoroutineLaunch, error)
	ListSnapshotsFunc        func(context.Context, string) ([]neo4jclient.Snapshot, error)
	GetSnapshotDiffFunc      func(context.Context, string, time.Time, time.Time) (*neo4jclient.SnapshotDiff, error)
}

var _ query.AnalysisReader = (*AnalysisFake)(nil)

func (f *AnalysisFake) DetectWriteConflicts(ctx context.Context, projectID string) ([]neo4jclient.WriteConflict, error) {
	if f != nil && f.DetectWriteConflictsFunc != nil {
		return f.DetectWriteConflictsFunc(ctx, projectID)
	}
	return nil, nil
}

func (f *AnalysisFake) GetComplexityReport(ctx context.Context, projectID string, minComplexity, limit int) ([]neo4jclient.HotspotEntry, error) {
	if f != nil && f.GetComplexityReportFunc != nil {
		return f.GetComplexityReportFunc(ctx, projectID, minComplexity, limit)
	}
	return nil, nil
}

func (f *AnalysisFake) DetectDeadCode(ctx context.Context, projectID string, excludePatterns []string) ([]neo4jclient.EntitySummary, error) {
	if f != nil && f.DetectDeadCodeFunc != nil {
		return f.DetectDeadCodeFunc(ctx, projectID, excludePatterns)
	}
	return nil, nil
}

func (f *AnalysisFake) GetGoroutineLaunches(ctx context.Context, projectID string) ([]neo4jclient.GoroutineLaunch, error) {
	if f != nil && f.GetGoroutineLaunchesFunc != nil {
		return f.GetGoroutineLaunchesFunc(ctx, projectID)
	}
	return nil, nil
}

func (f *AnalysisFake) ListSnapshots(ctx context.Context, projectID string) ([]neo4jclient.Snapshot, error) {
	if f != nil && f.ListSnapshotsFunc != nil {
		return f.ListSnapshotsFunc(ctx, projectID)
	}
	return nil, nil
}

func (f *AnalysisFake) GetSnapshotDiff(ctx context.Context, projectID string, oldTime, newTime time.Time) (*neo4jclient.SnapshotDiff, error) {
	if f != nil && f.GetSnapshotDiffFunc != nil {
		return f.GetSnapshotDiffFunc(ctx, projectID, oldTime, newTime)
	}
	return nil, nil
}
