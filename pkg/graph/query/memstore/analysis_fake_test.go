package memstore

import (
	"context"
	"testing"
	"time"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestAnalysisFakeListSnapshotsUsesScriptedFunction(t *testing.T) {
	var gotProjectID string
	createdAt := time.Unix(123, 0)
	fake := &AnalysisFake{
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
	if len(got) != 1 || got[0].ID != "p1" || !got[0].CreatedAt.Equal(createdAt) {
		t.Fatalf("snapshots = %#v, want scripted snapshot", got)
	}
}
