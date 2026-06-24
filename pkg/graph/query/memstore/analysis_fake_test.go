package memstore

import (
	"context"
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestAnalysisFakeListPackagesUsesScriptedFunction(t *testing.T) {
	var gotProjectID string
	var gotFilter string
	fake := &AnalysisFake{
		ListPackagesFunc: func(_ context.Context, projectID, filter string) ([]neo4jclient.PackageSummary, error) {
			gotProjectID = projectID
			gotFilter = filter
			return []neo4jclient.PackageSummary{{Path: "pkg/api"}}, nil
		},
	}

	got, err := fake.ListPackages(context.Background(), "p1", "api")
	if err != nil {
		t.Fatalf("ListPackages returned error: %v", err)
	}
	if gotProjectID != "p1" || gotFilter != "api" {
		t.Fatalf("args project=%q filter=%q, want p1/api", gotProjectID, gotFilter)
	}
	if len(got) != 1 || got[0].Path != "pkg/api" {
		t.Fatalf("packages = %#v, want scripted package", got)
	}
}
