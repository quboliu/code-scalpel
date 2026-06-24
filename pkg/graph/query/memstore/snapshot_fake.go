package memstore

import (
	"context"
	"time"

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
	ListSnapshotsFunc  func(context.Context, string) ([]query.Snapshot, error)
	SnapshotDiffFunc   func(context.Context, string, time.Time, time.Time) (*query.SnapshotDiff, error)
	ListSnapshotsCalls []ListSnapshotsCall
	SnapshotDiffCalls  []SnapshotDiffCall
}

var _ query.SnapshotReader = (*SnapshotFake)(nil)

func (f *SnapshotFake) ListSnapshots(ctx context.Context, projectID string) ([]query.Snapshot, error) {
	if f != nil {
		f.ListSnapshotsCalls = append(f.ListSnapshotsCalls, ListSnapshotsCall{ProjectID: projectID})
		if f.ListSnapshotsFunc != nil {
			return f.ListSnapshotsFunc(ctx, projectID)
		}
	}
	return nil, nil
}

func (f *SnapshotFake) SnapshotDiff(ctx context.Context, projectID string, oldTime, newTime time.Time) (*query.SnapshotDiff, error) {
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
