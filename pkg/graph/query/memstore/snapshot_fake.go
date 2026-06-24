package memstore

import (
	"context"
	"time"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

type ListSnapshotsCall struct {
	ProjectID string
}

type SnapshotDiffCall struct {
	ProjectID string
	OldTime   time.Time
	NewTime   time.Time
}

// SnapshotFake is a scriptable in-memory query.SnapshotReader for route tests.
type SnapshotFake struct {
	ListSnapshotsFunc  func(context.Context, string) ([]neo4jclient.Snapshot, error)
	SnapshotDiffFunc   func(context.Context, string, time.Time, time.Time) (*neo4jclient.SnapshotDiff, error)
	ListSnapshotsCalls []ListSnapshotsCall
	SnapshotDiffCalls  []SnapshotDiffCall
}

var _ query.SnapshotReader = (*SnapshotFake)(nil)

func (f *SnapshotFake) ListSnapshots(ctx context.Context, projectID string) ([]neo4jclient.Snapshot, error) {
	if f != nil {
		f.ListSnapshotsCalls = append(f.ListSnapshotsCalls, ListSnapshotsCall{ProjectID: projectID})
		if f.ListSnapshotsFunc != nil {
			return f.ListSnapshotsFunc(ctx, projectID)
		}
	}
	return nil, nil
}

func (f *SnapshotFake) SnapshotDiff(ctx context.Context, projectID string, oldTime, newTime time.Time) (*neo4jclient.SnapshotDiff, error) {
	if f != nil {
		f.SnapshotDiffCalls = append(f.SnapshotDiffCalls, SnapshotDiffCall{
			ProjectID: projectID,
			OldTime:   oldTime,
			NewTime:   newTime,
		})
		if f.SnapshotDiffFunc != nil {
			return f.SnapshotDiffFunc(ctx, projectID, oldTime, newTime)
		}
	}
	return nil, nil
}
