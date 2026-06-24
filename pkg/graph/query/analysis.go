package query

import (
	"context"
	"time"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// AnalysisReader provides the legacy /graph/analysis/* read queries.
type AnalysisReader interface {
	ListSnapshots(ctx context.Context, projectID string) ([]neo4jclient.Snapshot, error)
	GetSnapshotDiff(ctx context.Context, projectID string, oldTime, newTime time.Time) (*neo4jclient.SnapshotDiff, error)
}
