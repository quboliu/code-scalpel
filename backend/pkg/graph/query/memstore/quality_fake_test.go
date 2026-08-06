package memstore

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestQualityFakeWriteConflictsUsesScriptedFunctionAndRecordsCall(t *testing.T) {
	fake := &QualityFake{
		WriteConflictsFunc: func(_ context.Context, projectID string) ([]query.WriteConflict, error) {
			return []query.WriteConflict{{FieldID: projectID, FieldName: "count", Writers: []string{"A", "B"}}}, nil
		},
	}

	got, err := fake.WriteConflicts(context.Background(), "p1")
	if err != nil {
		t.Fatalf("WriteConflicts returned error: %v", err)
	}
	if len(fake.WriteConflictsCalls) != 1 || fake.WriteConflictsCalls[0] != (WriteConflictsCall{ProjectID: "p1"}) {
		t.Fatalf("calls = %#v, want p1", fake.WriteConflictsCalls)
	}
	if len(got) != 1 || got[0].FieldID != "p1" || len(got[0].Writers) != 2 {
		t.Fatalf("conflicts = %#v, want scripted conflict", got)
	}
}

func TestQualityFakeRecordsQualityCalls(t *testing.T) {
	fake := &QualityFake{}

	if _, err := fake.ComplexityReport(context.Background(), "p1", 7, 11); err != nil {
		t.Fatalf("ComplexityReport returned error: %v", err)
	}
	if _, err := fake.DeadCode(context.Background(), "p1", []string{"internal"}); err != nil {
		t.Fatalf("DeadCode returned error: %v", err)
	}
	if _, err := fake.GoroutineLaunches(context.Background(), "p1"); err != nil {
		t.Fatalf("GoroutineLaunches returned error: %v", err)
	}

	if len(fake.ComplexityReportCalls) != 1 || fake.ComplexityReportCalls[0] != (ComplexityReportCall{ProjectID: "p1", MinComplexity: 7, Limit: 11}) {
		t.Fatalf("complexity calls = %#v", fake.ComplexityReportCalls)
	}
	if len(fake.DeadCodeCalls) != 1 || fake.DeadCodeCalls[0].ProjectID != "p1" || len(fake.DeadCodeCalls[0].ExcludePatterns) != 1 || fake.DeadCodeCalls[0].ExcludePatterns[0] != "internal" {
		t.Fatalf("dead code calls = %#v", fake.DeadCodeCalls)
	}
	if len(fake.GoroutineLaunchesCalls) != 1 || fake.GoroutineLaunchesCalls[0] != (GoroutineLaunchesCall{ProjectID: "p1"}) {
		t.Fatalf("goroutine calls = %#v", fake.GoroutineLaunchesCalls)
	}
}
