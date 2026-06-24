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

func (a *AnalysisAdapter) ListSnapshots(ctx context.Context, projectID string) ([]neo4jclient.Snapshot, error) {
	return a.client.ListSnapshots(ctx, projectID)
}

func (a *AnalysisAdapter) GetSnapshotDiff(ctx context.Context, projectID string, oldTime, newTime time.Time) (*neo4jclient.SnapshotDiff, error) {
	return a.client.GetSnapshotDiff(ctx, projectID, oldTime, newTime)
}
