package query

import (
	"context"
	"time"
)

// Snapshot represents a point-in-time analysis snapshot for a project.
type Snapshot struct {
	ID              string    `json:"id"`
	ProjectID       string    `json:"project_id"`
	Version         int       `json:"version"`
	Label           string    `json:"label,omitempty"`
	CommitHash      string    `json:"commit_hash,omitempty"`
	CreatedAt       time.Time `json:"created_at"`
	Status          string    `json:"status"`
	NodeCount       int64     `json:"node_count"`
	EdgeCount       int64     `json:"edge_count"`
	NodesAdded      int64     `json:"nodes_added"`
	NodesModified   int64     `json:"nodes_modified"`
	NodesRemoved    int64     `json:"nodes_removed"`
	Language        string    `json:"language,omitempty"`
	AnalyzerVersion string    `json:"analyzer_version,omitempty"`
}

// SnapshotDiffEntry represents a single entity change between two snapshots.
type SnapshotDiffEntry struct {
	EntityID      string `json:"entity_id"`
	Name          string `json:"name"`
	Kind          string `json:"kind"`
	File          string `json:"file,omitempty"`
	ChangeType    string `json:"change_type"`
	ChangeSummary string `json:"change_summary,omitempty"`
}

// SnapshotDiff contains the diff between two snapshots.
type SnapshotDiff struct {
	OldSnapshotID string              `json:"old_snapshot_id"`
	NewSnapshotID string              `json:"new_snapshot_id"`
	Added         []SnapshotDiffEntry `json:"added"`
	Removed       []SnapshotDiffEntry `json:"removed"`
	Modified      []SnapshotDiffEntry `json:"modified"`
}

// SnapshotReader is the graph analysis-history seam used by Graph HTTP endpoints.
type SnapshotReader interface {
	ListSnapshots(ctx context.Context, projectID string) ([]Snapshot, error)
	SnapshotDiff(ctx context.Context, projectID string, oldTime, newTime time.Time) (*SnapshotDiff, error)
}
