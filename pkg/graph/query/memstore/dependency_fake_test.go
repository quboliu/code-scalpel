package memstore

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestDependencyFakeTransitiveDepsUsesScriptedFunctionAndRecordsCall(t *testing.T) {
	fake := &DependencyFake{
		TransitiveDepsFunc: func(_ context.Context, projectID, packagePath string, maxDepth int) ([]query.DependencyInfo, error) {
			return []query.DependencyInfo{{ID: projectID, Name: packagePath, Depth: maxDepth}}, nil
		},
	}

	got, err := fake.TransitiveDeps(context.Background(), "p1", "pkg/api", 4)
	if err != nil {
		t.Fatalf("TransitiveDeps returned error: %v", err)
	}
	if len(fake.TransitiveDepsCalls) != 1 || fake.TransitiveDepsCalls[0] != (TransitiveDepsCall{
		ProjectID: "p1", PackagePath: "pkg/api", MaxDepth: 4,
	}) {
		t.Fatalf("calls = %#v, want p1/pkg/api/4", fake.TransitiveDepsCalls)
	}
	if len(got) != 1 || got[0].Name != "pkg/api" || got[0].Depth != 4 {
		t.Fatalf("deps = %#v, want scripted dependency", got)
	}
}

func TestDependencyFakePackageImportsUsesScriptedFunctionAndRecordsCall(t *testing.T) {
	fake := &DependencyFake{
		PackageImportsFunc: func(_ context.Context, projectID, packagePath, direction string) (*query.ImportRelations, error) {
			return &query.ImportRelations{
				Imports: []query.ImportEntry{{Path: projectID + "/" + packagePath, Alias: direction}},
			}, nil
		},
	}

	got, err := fake.PackageImports(context.Background(), "p1", "pkg/api", "imports")
	if err != nil {
		t.Fatalf("PackageImports returned error: %v", err)
	}
	if len(fake.PackageImportsCalls) != 1 || fake.PackageImportsCalls[0] != (PackageImportsCall{
		ProjectID: "p1", PackagePath: "pkg/api", Direction: "imports",
	}) {
		t.Fatalf("calls = %#v, want p1/pkg/api/imports", fake.PackageImportsCalls)
	}
	if got == nil || len(got.Imports) != 1 || got.Imports[0].Path != "p1/pkg/api" || got.Imports[0].Alias != "imports" {
		t.Fatalf("imports = %#v, want scripted imports", got)
	}
}

func TestDependencyFakeRecordsCircularAndCouplingCalls(t *testing.T) {
	fake := &DependencyFake{}

	if _, err := fake.CircularDeps(context.Background(), "p1"); err != nil {
		t.Fatalf("CircularDeps returned error: %v", err)
	}
	if _, err := fake.CouplingReport(context.Background(), "p1"); err != nil {
		t.Fatalf("CouplingReport returned error: %v", err)
	}

	if len(fake.CircularDepsCalls) != 1 || fake.CircularDepsCalls[0] != (CircularDepsCall{ProjectID: "p1"}) {
		t.Fatalf("circular calls = %#v", fake.CircularDepsCalls)
	}
	if len(fake.CouplingReportCalls) != 1 || fake.CouplingReportCalls[0] != (CouplingReportCall{ProjectID: "p1"}) {
		t.Fatalf("coupling calls = %#v", fake.CouplingReportCalls)
	}
}
