package tools

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestListPackagesToolUsesNavigationReader(t *testing.T) {
	fake := &memstore.NavigationFake{
		ListPackagesFunc: func(_ context.Context, projectID, filter string) ([]query.PackageSummary, error) {
			return []query.PackageSummary{{
				Path: projectID + "/" + filter, Name: "api", FileCount: 2, TypeCount: 3, FunctionCount: 5,
			}}, nil
		},
	}
	tool := &ListPackagesTool{Navigation: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1", "filter": "api"})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	packages, ok := got.([]query.PackageSummary)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.PackageSummary", got)
	}
	if len(packages) != 1 || packages[0].Path != "p1/api" || packages[0].FunctionCount != 5 {
		t.Fatalf("packages = %#v, want scripted package", packages)
	}
	if len(fake.ListPackagesCalls) != 1 || fake.ListPackagesCalls[0] != (memstore.ListPackagesCall{ProjectID: "p1", Filter: "api"}) {
		t.Fatalf("calls = %#v, want p1/api", fake.ListPackagesCalls)
	}
}

func TestListPackageContentsToolUsesNavigationReader(t *testing.T) {
	fake := &memstore.NavigationFake{
		ListPackageContentsFunc: func(_ context.Context, projectID, packagePath, kind string) ([]query.EntitySummary, error) {
			return []query.EntitySummary{{ID: projectID, QualifiedName: packagePath + ".Serve", Kind: kind}}, nil
		},
	}
	tool := &ListPackageContentsTool{Navigation: fake}

	got, err := tool.Execute(context.Background(), map[string]any{
		"project_id": "p1",
		"package":    "pkg/api",
		"kind":       "function",
	})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	entities, ok := got.([]query.EntitySummary)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.EntitySummary", got)
	}
	if len(entities) != 1 || entities[0].QualifiedName != "pkg/api.Serve" {
		t.Fatalf("entities = %#v, want scripted entity", entities)
	}
	if len(fake.ListPackageContentsCalls) != 1 || fake.ListPackageContentsCalls[0] != (memstore.ListPackageContentsCall{
		ProjectID: "p1", PackagePath: "pkg/api", Kind: "function",
	}) {
		t.Fatalf("calls = %#v, want p1/pkg/api/function", fake.ListPackageContentsCalls)
	}
}

func TestGetEntityDetailToolUsesNavigationReader(t *testing.T) {
	fake := &memstore.NavigationFake{
		EntityDetailFunc: func(_ context.Context, projectID, entityID string) (*query.EntityDetail, error) {
			return &query.EntityDetail{
				EntitySummary: query.EntitySummary{ID: entityID, Name: projectID, Kind: "Struct"},
				Methods:       []query.EntitySummary{{ID: "m1", Name: "Serve"}},
			}, nil
		},
	}
	tool := &GetEntityDetailTool{Navigation: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1", "entity_id": "svc"})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	detail, ok := got.(*query.EntityDetail)
	if !ok {
		t.Fatalf("Execute returned %T, want *query.EntityDetail", got)
	}
	if detail.ID != "svc" || len(detail.Methods) != 1 || detail.Methods[0].Name != "Serve" {
		t.Fatalf("detail = %#v, want scripted detail", detail)
	}
	if len(fake.EntityDetailCalls) != 1 || fake.EntityDetailCalls[0] != (memstore.EntityDetailCall{ProjectID: "p1", EntityID: "svc"}) {
		t.Fatalf("calls = %#v, want p1/svc", fake.EntityDetailCalls)
	}
}

func TestGetFileDeclarationsToolUsesNavigationReader(t *testing.T) {
	fake := &memstore.NavigationFake{
		FileDeclarationsFunc: func(_ context.Context, projectID, filePath string) ([]query.EntitySummary, error) {
			return []query.EntitySummary{{ID: projectID, File: filePath, Name: "Serve"}}, nil
		},
	}
	tool := &GetFileDeclarationsTool{Navigation: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1", "file": "pkg/api/server.go"})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	entities, ok := got.([]query.EntitySummary)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.EntitySummary", got)
	}
	if len(entities) != 1 || entities[0].File != "pkg/api/server.go" {
		t.Fatalf("entities = %#v, want scripted declaration", entities)
	}
	if len(fake.FileDeclarationsCalls) != 1 || fake.FileDeclarationsCalls[0] != (memstore.FileDeclarationsCall{
		ProjectID: "p1", FilePath: "pkg/api/server.go",
	}) {
		t.Fatalf("calls = %#v, want p1/pkg/api/server.go", fake.FileDeclarationsCalls)
	}
}

func TestNavigationToolsReturnConfiguredError(t *testing.T) {
	tools := []struct {
		name string
		run  func() error
	}{
		{
			name: "list_packages",
			run: func() error {
				_, err := (&ListPackagesTool{}).Execute(context.Background(), map[string]any{"project_id": "p1"})
				return err
			},
		},
		{
			name: "list_package_contents",
			run: func() error {
				_, err := (&ListPackageContentsTool{}).Execute(context.Background(), map[string]any{"project_id": "p1", "package": "pkg/api"})
				return err
			},
		},
		{
			name: "get_entity_detail",
			run: func() error {
				_, err := (&GetEntityDetailTool{}).Execute(context.Background(), map[string]any{"project_id": "p1", "entity_id": "svc"})
				return err
			},
		},
		{
			name: "get_file_declarations",
			run: func() error {
				_, err := (&GetFileDeclarationsTool{}).Execute(context.Background(), map[string]any{"project_id": "p1", "file": "pkg/api/server.go"})
				return err
			},
		},
	}

	for _, tt := range tools {
		t.Run(tt.name, func(t *testing.T) {
			if err := tt.run(); err == nil {
				t.Fatalf("Execute returned nil error, want reader configuration error")
			}
		})
	}
}
