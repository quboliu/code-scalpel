package memstore

import (
	"context"
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestAnalysisFakeGetPackageImportsUsesScriptedFunction(t *testing.T) {
	var gotProjectID string
	var gotPkgPath string
	var gotDirection string
	fake := &AnalysisFake{
		GetPackageImportsFunc: func(_ context.Context, projectID, pkgPath, direction string) (*neo4jclient.ImportRelations, error) {
			gotProjectID = projectID
			gotPkgPath = pkgPath
			gotDirection = direction
			return &neo4jclient.ImportRelations{
				Imports: []neo4jclient.ImportEntry{{Path: "pkg/db"}},
			}, nil
		},
	}

	got, err := fake.GetPackageImports(context.Background(), "p1", "pkg/api", "imports")
	if err != nil {
		t.Fatalf("GetPackageImports returned error: %v", err)
	}
	if gotProjectID != "p1" || gotPkgPath != "pkg/api" || gotDirection != "imports" {
		t.Fatalf("args project=%q package=%q direction=%q, want p1/pkg/api/imports", gotProjectID, gotPkgPath, gotDirection)
	}
	if got == nil || len(got.Imports) != 1 || got.Imports[0].Path != "pkg/db" {
		t.Fatalf("imports = %#v, want scripted imports", got)
	}
}
