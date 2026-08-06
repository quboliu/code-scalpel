package neo4jstore

import (
	"testing"
	"time"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestMapSnapshotsPreservesPublicFields(t *testing.T) {
	createdAt := time.Unix(123, 0).UTC()
	got := mapSnapshots([]neo4jclient.Snapshot{{
		ID:              "snap-1",
		ProjectID:       "p1",
		Version:         7,
		Label:           "before",
		CommitHash:      "abc123",
		CreatedAt:       createdAt,
		Status:          "active",
		NodeCount:       10,
		EdgeCount:       20,
		NodesAdded:      1,
		NodesModified:   2,
		NodesRemoved:    3,
		Language:        "go",
		AnalyzerVersion: "v1",
	}})

	if len(got) != 1 {
		t.Fatalf("snapshots len=%d, want 1", len(got))
	}
	snap := got[0]
	if snap.ID != "snap-1" || snap.ProjectID != "p1" || snap.Version != 7 ||
		snap.Label != "before" || snap.CommitHash != "abc123" ||
		!snap.CreatedAt.Equal(createdAt) || snap.Status != "active" ||
		snap.NodeCount != 10 || snap.EdgeCount != 20 ||
		snap.NodesAdded != 1 || snap.NodesModified != 2 || snap.NodesRemoved != 3 ||
		snap.Language != "go" || snap.AnalyzerVersion != "v1" {
		t.Fatalf("snapshot = %+v, want all public fields preserved", snap)
	}
}

func TestMapSnapshotDiffPreservesEntries(t *testing.T) {
	got := mapSnapshotDiff(&neo4jclient.SnapshotDiff{
		OldSnapshotID: "old",
		NewSnapshotID: "new",
		Added: []neo4jclient.SnapshotDiffEntry{{
			EntityID:      "fn:new",
			Name:          "NewFunc",
			Kind:          "Function",
			File:          "a.go",
			ChangeType:    "added",
			ChangeSummary: "created",
		}},
		Removed: []neo4jclient.SnapshotDiffEntry{{
			EntityID:   "fn:old",
			Name:       "OldFunc",
			Kind:       "Function",
			ChangeType: "removed",
		}},
		Modified: []neo4jclient.SnapshotDiffEntry{{
			EntityID:   "fn:mod",
			Name:       "ModFunc",
			Kind:       "Function",
			File:       "b.go",
			ChangeType: "modified",
		}},
	})

	if got == nil {
		t.Fatal("diff is nil, want mapped diff")
	}
	if got.OldSnapshotID != "old" || got.NewSnapshotID != "new" {
		t.Fatalf("snapshot ids old=%q new=%q, want old/new", got.OldSnapshotID, got.NewSnapshotID)
	}
	if len(got.Added) != 1 || got.Added[0].EntityID != "fn:new" ||
		got.Added[0].ChangeSummary != "created" {
		t.Fatalf("added entries = %+v, want mapped added entry", got.Added)
	}
	if len(got.Removed) != 1 || got.Removed[0].EntityID != "fn:old" {
		t.Fatalf("removed entries = %+v, want mapped removed entry", got.Removed)
	}
	if len(got.Modified) != 1 || got.Modified[0].EntityID != "fn:mod" ||
		got.Modified[0].File != "b.go" {
		t.Fatalf("modified entries = %+v, want mapped modified entry", got.Modified)
	}
}
