package memstore

import (
	"context"
	"time"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// AnalysisFake is a scriptable in-memory query.AnalysisReader for route tests.
type AnalysisFake struct {
	ListSnapshotsFunc   func(context.Context, string) ([]neo4jclient.Snapshot, error)
	GetSnapshotDiffFunc func(context.Context, string, time.Time, time.Time) (*neo4jclient.SnapshotDiff, error)
}

var _ query.AnalysisReader = (*AnalysisFake)(nil)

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
