package neo4jstore

import (
	"context"
	"time"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// SnapshotAdapter satisfies query.SnapshotReader against Neo4j.
type SnapshotAdapter struct {
	client *neo4jclient.Client
}

func NewSnapshotAdapter(client *neo4jclient.Client) *SnapshotAdapter {
	return &SnapshotAdapter{client: client}
}

var _ query.SnapshotReader = (*SnapshotAdapter)(nil)

func (a *SnapshotAdapter) ListSnapshots(ctx context.Context, projectID string) ([]neo4jclient.Snapshot, error) {
	return a.client.ListSnapshots(ctx, projectID)
}

func (a *SnapshotAdapter) SnapshotDiff(ctx context.Context, projectID string, oldTime, newTime time.Time) (*neo4jclient.SnapshotDiff, error) {
	return a.client.GetSnapshotDiff(ctx, projectID, oldTime, newTime)
}
