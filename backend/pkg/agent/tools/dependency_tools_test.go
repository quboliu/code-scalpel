package tools

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestGetTransitiveDepsToolUsesDependencyReader(t *testing.T) {
	fake := &memstore.DependencyFake{
		TransitiveDepsFunc: func(_ context.Context, projectID, packagePath string, maxDepth int) ([]query.DependencyInfo, error) {
			return []query.DependencyInfo{{ID: projectID, Name: packagePath, Depth: maxDepth}}, nil
		},
	}
	tool := &GetTransitiveDepsTool{Dependency: fake}

	got, err := tool.Execute(context.Background(), map[string]any{
		"project_id": "p1",
		"package":    "pkg/api",
		"max_depth":  4,
	})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	deps, ok := got.([]query.DependencyInfo)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.DependencyInfo", got)
	}
	if len(deps) != 1 || deps[0].Name != "pkg/api" || deps[0].Depth != 4 {
		t.Fatalf("deps = %#v, want scripted dependency", deps)
	}
	if len(fake.TransitiveDepsCalls) != 1 || fake.TransitiveDepsCalls[0] != (memstore.TransitiveDepsCall{
		ProjectID: "p1", PackagePath: "pkg/api", MaxDepth: 4,
	}) {
		t.Fatalf("calls = %#v, want p1/pkg/api/4", fake.TransitiveDepsCalls)
	}
}

func TestDetectCircularDepsToolUsesDependencyReader(t *testing.T) {
	fake := &memstore.DependencyFake{
		CircularDepsFunc: func(_ context.Context, projectID string) ([][]string, error) {
			return [][]string{{projectID, "pkg/api", projectID}}, nil
		},
	}
	tool := &DetectCircularDepsTool{Dependency: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1"})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	cycles, ok := got.([][]string)
	if !ok {
		t.Fatalf("Execute returned %T, want [][]string", got)
	}
	if len(cycles) != 1 || len(cycles[0]) != 3 || cycles[0][1] != "pkg/api" {
		t.Fatalf("cycles = %#v, want scripted cycle", cycles)
	}
	if len(fake.CircularDepsCalls) != 1 || fake.CircularDepsCalls[0] != (memstore.CircularDepsCall{ProjectID: "p1"}) {
		t.Fatalf("calls = %#v, want p1", fake.CircularDepsCalls)
	}
}

func TestGetCouplingReportToolUsesDependencyReader(t *testing.T) {
	fake := &memstore.DependencyFake{
		CouplingReportFunc: func(_ context.Context, projectID string) ([]query.CouplingInfo, error) {
			return []query.CouplingInfo{{
				PackagePath: projectID + "/pkg/api", AfferentCoupling: 2, EfferentCoupling: 3, Instability: 0.6,
			}}, nil
		},
	}
	tool := &GetCouplingReportTool{Dependency: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1"})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	report, ok := got.([]query.CouplingInfo)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.CouplingInfo", got)
	}
	if len(report) != 1 || report[0].PackagePath != "p1/pkg/api" || report[0].Instability != 0.6 {
		t.Fatalf("report = %#v, want scripted coupling report", report)
	}
	if len(fake.CouplingReportCalls) != 1 || fake.CouplingReportCalls[0] != (memstore.CouplingReportCall{ProjectID: "p1"}) {
		t.Fatalf("calls = %#v, want p1", fake.CouplingReportCalls)
	}
}

func TestDependencyToolsReturnConfiguredError(t *testing.T) {
	tests := []struct {
		name string
		run  func() error
	}{
		{
			name: "get_transitive_deps",
			run: func() error {
				_, err := (&GetTransitiveDepsTool{}).Execute(context.Background(), map[string]any{"project_id": "p1", "package": "pkg/api"})
				return err
			},
		},
		{
			name: "detect_circular_deps",
			run: func() error {
				_, err := (&DetectCircularDepsTool{}).Execute(context.Background(), map[string]any{"project_id": "p1"})
				return err
			},
		},
		{
			name: "get_coupling_report",
			run: func() error {
				_, err := (&GetCouplingReportTool{}).Execute(context.Background(), map[string]any{"project_id": "p1"})
				return err
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if err := tt.run(); err == nil {
				t.Fatalf("Execute returned nil error, want reader configuration error")
			}
		})
	}
}
