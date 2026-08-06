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

func (a *SnapshotAdapter) ListSnapshots(ctx context.Context, projectID string) ([]query.Snapshot, error) {
	snapshots, err := a.client.ListSnapshots(ctx, projectID)
	if err != nil {
		return nil, err
	}
	return mapSnapshots(snapshots), nil
}

func (a *SnapshotAdapter) SnapshotDiff(ctx context.Context, projectID string, oldTime, newTime time.Time) (*query.SnapshotDiff, error) {
	diff, err := a.client.GetSnapshotDiff(ctx, projectID, oldTime, newTime)
	if err != nil {
		return nil, err
	}
	return mapSnapshotDiff(diff), nil
}

func mapSnapshots(in []neo4jclient.Snapshot) []query.Snapshot {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.Snapshot, 0, len(in))
	for i := range in {
		snap := in[i]
		out = append(out, query.Snapshot{
			ID:              snap.ID,
			ProjectID:       snap.ProjectID,
			Version:         snap.Version,
			Label:           snap.Label,
			CommitHash:      snap.CommitHash,
			CreatedAt:       snap.CreatedAt,
			Status:          snap.Status,
			NodeCount:       snap.NodeCount,
			EdgeCount:       snap.EdgeCount,
			NodesAdded:      snap.NodesAdded,
			NodesModified:   snap.NodesModified,
			NodesRemoved:    snap.NodesRemoved,
			Language:        snap.Language,
			AnalyzerVersion: snap.AnalyzerVersion,
		})
	}
	return out
}

func mapSnapshotDiff(in *neo4jclient.SnapshotDiff) *query.SnapshotDiff {
	if in == nil {
		return nil
	}
	return &query.SnapshotDiff{
		OldSnapshotID: in.OldSnapshotID,
		NewSnapshotID: in.NewSnapshotID,
		Added:         mapSnapshotDiffEntries(in.Added),
		Removed:       mapSnapshotDiffEntries(in.Removed),
		Modified:      mapSnapshotDiffEntries(in.Modified),
	}
}

func mapSnapshotDiffEntries(in []neo4jclient.SnapshotDiffEntry) []query.SnapshotDiffEntry {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.SnapshotDiffEntry, 0, len(in))
	for _, entry := range in {
		out = append(out, query.SnapshotDiffEntry{
			EntityID:      entry.EntityID,
			Name:          entry.Name,
			Kind:          entry.Kind,
			File:          entry.File,
			ChangeType:    entry.ChangeType,
			ChangeSummary: entry.ChangeSummary,
		})
	}
	return out
}
