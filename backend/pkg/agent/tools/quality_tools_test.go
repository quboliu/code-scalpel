package tools

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestDetectWriteConflictsToolUsesQualityReader(t *testing.T) {
	fake := &memstore.QualityFake{
		WriteConflictsFunc: func(_ context.Context, projectID string) ([]query.WriteConflict, error) {
			return []query.WriteConflict{{FieldID: projectID, FieldName: "count", Writers: []string{"A", "B"}}}, nil
		},
	}
	tool := &DetectWriteConflictsTool{Quality: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1"})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	conflicts, ok := got.([]query.WriteConflict)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.WriteConflict", got)
	}
	if len(conflicts) != 1 || conflicts[0].FieldID != "p1" || len(conflicts[0].Writers) != 2 {
		t.Fatalf("conflicts = %#v, want scripted conflict", conflicts)
	}
	if len(fake.WriteConflictsCalls) != 1 || fake.WriteConflictsCalls[0] != (memstore.WriteConflictsCall{ProjectID: "p1"}) {
		t.Fatalf("calls = %#v, want p1", fake.WriteConflictsCalls)
	}
}

func TestGetComplexityReportToolUsesQualityReader(t *testing.T) {
	fake := &memstore.QualityFake{
		ComplexityReportFunc: func(_ context.Context, projectID string, minComplexity, limit int) ([]query.HotspotEntry, error) {
			return []query.HotspotEntry{{ID: projectID, Name: "Serve", Count: minComplexity + limit}}, nil
		},
	}
	tool := &GetComplexityReportTool{Quality: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1", "min_complexity": 8, "limit": 13})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	entries, ok := got.([]query.HotspotEntry)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.HotspotEntry", got)
	}
	if len(entries) != 1 || entries[0].Count != 21 {
		t.Fatalf("entries = %#v, want scripted complexity entry", entries)
	}
	if len(fake.ComplexityReportCalls) != 1 || fake.ComplexityReportCalls[0] != (memstore.ComplexityReportCall{ProjectID: "p1", MinComplexity: 8, Limit: 13}) {
		t.Fatalf("calls = %#v, want p1/8/13", fake.ComplexityReportCalls)
	}
}

func TestDetectDeadCodeToolUsesQualityReader(t *testing.T) {
	fake := &memstore.QualityFake{
		DeadCodeFunc: func(_ context.Context, projectID string, excludePatterns []string) ([]query.EntitySummary, error) {
			return []query.EntitySummary{{ID: projectID, Name: excludePatterns[0]}}, nil
		},
	}
	tool := &DetectDeadCodeTool{Quality: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1", "exclude_patterns": []any{"internal"}})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	entities, ok := got.([]query.EntitySummary)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.EntitySummary", got)
	}
	if len(entities) != 1 || entities[0].Name != "internal" {
		t.Fatalf("entities = %#v, want scripted dead code entity", entities)
	}
	if len(fake.DeadCodeCalls) != 1 || fake.DeadCodeCalls[0].ProjectID != "p1" || len(fake.DeadCodeCalls[0].ExcludePatterns) != 1 || fake.DeadCodeCalls[0].ExcludePatterns[0] != "internal" {
		t.Fatalf("calls = %#v, want p1/internal", fake.DeadCodeCalls)
	}
}

func TestGetGoroutineLaunchesToolUsesQualityReader(t *testing.T) {
	fake := &memstore.QualityFake{
		GoroutineLaunchesFunc: func(_ context.Context, projectID string) ([]query.GoroutineLaunch, error) {
			return []query.GoroutineLaunch{{LauncherID: projectID, TargetName: "worker"}}, nil
		},
	}
	tool := &GetGoroutineLaunchesTool{Quality: fake}

	got, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1"})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	launches, ok := got.([]query.GoroutineLaunch)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.GoroutineLaunch", got)
	}
	if len(launches) != 1 || launches[0].TargetName != "worker" {
		t.Fatalf("launches = %#v, want scripted goroutine launch", launches)
	}
	if len(fake.GoroutineLaunchesCalls) != 1 || fake.GoroutineLaunchesCalls[0] != (memstore.GoroutineLaunchesCall{ProjectID: "p1"}) {
		t.Fatalf("calls = %#v, want p1", fake.GoroutineLaunchesCalls)
	}
}

func TestQualityToolsReturnConfiguredError(t *testing.T) {
	tests := []struct {
		name string
		run  func() error
	}{
		{
			name: "detect_write_conflicts",
			run: func() error {
				_, err := (&DetectWriteConflictsTool{}).Execute(context.Background(), map[string]any{"project_id": "p1"})
				return err
			},
		},
		{
			name: "get_complexity_report",
			run: func() error {
				_, err := (&GetComplexityReportTool{}).Execute(context.Background(), map[string]any{"project_id": "p1"})
				return err
			},
		},
		{
			name: "detect_dead_code",
			run: func() error {
				_, err := (&DetectDeadCodeTool{}).Execute(context.Background(), map[string]any{"project_id": "p1"})
				return err
			},
		},
		{
			name: "get_goroutine_launches",
			run: func() error {
				_, err := (&GetGoroutineLaunchesTool{}).Execute(context.Background(), map[string]any{"project_id": "p1"})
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
