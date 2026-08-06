package memstore

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestNavigationFakeListPackagesUsesScriptedFunctionAndRecordsCall(t *testing.T) {
	fake := &NavigationFake{
		ListPackagesFunc: func(_ context.Context, projectID, filter string) ([]query.PackageSummary, error) {
			return []query.PackageSummary{{Path: projectID + "/" + filter}}, nil
		},
	}

	got, err := fake.ListPackages(context.Background(), "p1", "api")
	if err != nil {
		t.Fatalf("ListPackages returned error: %v", err)
	}
	if len(fake.ListPackagesCalls) != 1 || fake.ListPackagesCalls[0] != (ListPackagesCall{ProjectID: "p1", Filter: "api"}) {
		t.Fatalf("calls = %#v, want p1/api", fake.ListPackagesCalls)
	}
	if len(got) != 1 || got[0].Path != "p1/api" {
		t.Fatalf("packages = %#v, want scripted package", got)
	}
}

func TestNavigationFakeRecordsNavigationCalls(t *testing.T) {
	fake := &NavigationFake{}

	if _, err := fake.ListPackageContents(context.Background(), "p1", "pkg/api", "function"); err != nil {
		t.Fatalf("ListPackageContents returned error: %v", err)
	}
	if _, err := fake.EntityDetail(context.Background(), "p1", "fn1"); err != nil {
		t.Fatalf("EntityDetail returned error: %v", err)
	}
	if _, err := fake.FileDeclarations(context.Background(), "p1", "pkg/api/server.go"); err != nil {
		t.Fatalf("FileDeclarations returned error: %v", err)
	}

	if len(fake.ListPackageContentsCalls) != 1 || fake.ListPackageContentsCalls[0] != (ListPackageContentsCall{
		ProjectID: "p1", PackagePath: "pkg/api", Kind: "function",
	}) {
		t.Fatalf("package contents calls = %#v", fake.ListPackageContentsCalls)
	}
	if len(fake.EntityDetailCalls) != 1 || fake.EntityDetailCalls[0] != (EntityDetailCall{ProjectID: "p1", EntityID: "fn1"}) {
		t.Fatalf("entity detail calls = %#v", fake.EntityDetailCalls)
	}
	if len(fake.FileDeclarationsCalls) != 1 || fake.FileDeclarationsCalls[0] != (FileDeclarationsCall{
		ProjectID: "p1", FilePath: "pkg/api/server.go",
	}) {
		t.Fatalf("file declaration calls = %#v", fake.FileDeclarationsCalls)
	}
}
