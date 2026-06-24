package memstore

import (
	"context"
	"testing"
	"time"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestSnapshotFakeListSnapshotsUsesScriptedFunction(t *testing.T) {
	var gotProjectID string
	createdAt := time.Unix(123, 0)
	fake := &SnapshotFake{
		ListSnapshotsFunc: func(_ context.Context, projectID string) ([]neo4jclient.Snapshot, error) {
			gotProjectID = projectID
			return []neo4jclient.Snapshot{{ID: projectID, CreatedAt: createdAt}}, nil
		},
	}

	got, err := fake.ListSnapshots(context.Background(), "p1")
	if err != nil {
		t.Fatalf("ListSnapshots returned error: %v", err)
	}
	if gotProjectID != "p1" {
		t.Fatalf("project=%q, want p1", gotProjectID)
	}
	if len(fake.ListSnapshotsCalls) != 1 || fake.ListSnapshotsCalls[0].ProjectID != "p1" {
		t.Fatalf("ListSnapshotsCalls = %#v, want project p1", fake.ListSnapshotsCalls)
	}
	if len(got) != 1 || got[0].ID != "p1" || !got[0].CreatedAt.Equal(createdAt) {
		t.Fatalf("snapshots = %#v, want scripted snapshot", got)
	}
}

func TestSnapshotFakeSnapshotDiffUsesScriptedFunction(t *testing.T) {
	oldTime := time.Unix(100, 0)
	newTime := time.Unix(200, 0)
	fake := &SnapshotFake{
		SnapshotDiffFunc: func(_ context.Context, projectID string, oldTime, newTime time.Time) (*neo4jclient.SnapshotDiff, error) {
			if projectID != "p1" {
				t.Fatalf("project=%q, want p1", projectID)
			}
			if !oldTime.Equal(time.Unix(100, 0)) || !newTime.Equal(time.Unix(200, 0)) {
				t.Fatalf("times old=%s new=%s, want scripted times", oldTime, newTime)
			}
			return &neo4jclient.SnapshotDiff{
				Added: []neo4jclient.SnapshotDiffEntry{{EntityID: "fn:new", Name: "NewFunc"}},
			}, nil
		},
	}

	got, err := fake.SnapshotDiff(context.Background(), "p1", oldTime, newTime)
	if err != nil {
		t.Fatalf("SnapshotDiff returned error: %v", err)
	}
	if len(fake.SnapshotDiffCalls) != 1 || fake.SnapshotDiffCalls[0].ProjectID != "p1" ||
		!fake.SnapshotDiffCalls[0].OldTime.Equal(oldTime) || !fake.SnapshotDiffCalls[0].NewTime.Equal(newTime) {
		t.Fatalf("SnapshotDiffCalls = %#v, want recorded call", fake.SnapshotDiffCalls)
	}
	if got == nil || len(got.Added) != 1 || got.Added[0].EntityID != "fn:new" {
		t.Fatalf("diff = %#v, want scripted diff", got)
	}
}
