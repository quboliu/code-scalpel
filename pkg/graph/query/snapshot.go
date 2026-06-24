package query

import (
	"context"
	"time"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// SnapshotReader is the graph analysis-history seam used by Graph HTTP endpoints.
type SnapshotReader interface {
	ListSnapshots(ctx context.Context, projectID string) ([]neo4jclient.Snapshot, error)
	SnapshotDiff(ctx context.Context, projectID string, oldTime, newTime time.Time) (*neo4jclient.SnapshotDiff, error)
}
