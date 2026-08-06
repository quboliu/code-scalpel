package graph

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestGetProjectInsightsBuildsSnapshotWithInjectedInsightReader(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	mustExecLayoutRebuild(t, db, `CREATE TABLE graph_insight_snapshots (
		id text primary key,
		project_id text not null,
		version text not null,
		payload text not null,
		built_at datetime,
		created_at datetime,
		updated_at datetime
	)`)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	codeAnalysisAt := time.Date(2026, 6, 24, 11, 32, 0, 0, time.UTC)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess, codeAnalysisAt)

	reader := &memstore.InsightFake{
		ProjectInsightSnapshots: map[string]*query.GraphInsights{
			projectID.String(): {
				Summary: query.GraphInsightsSummary{
					Packages: 3,
					Calls:    7,
				},
				HotFiles: []query.HotspotItem{{
					ID:    "file:pkg/graph/service.go",
					Name:  "service.go",
					File:  "pkg/graph/service.go",
					Score: 91,
				}},
				CrossPackageCalls: []query.CallPairItem{{Source: "pkg/api", Target: "pkg/graph", Calls: 5, Score: 5}},
			},
		},
		ProjectLimits: map[string]int{},
	}
	svc := NewService(NewGormRepository(db), config.GraphConfig{}).WithReadModel(serviceTestReadModel{insights: reader})

	got, err := svc.GetProjectInsights(context.Background(), projectID, ownerID)
	if err != nil {
		t.Fatalf("GetProjectInsights returned error: %v", err)
	}
	if got.Summary.Packages != 3 || got.Summary.Calls != 7 {
		t.Fatalf("summary = %#v, want injected insight summary", got.Summary)
	}
	if len(got.HotFiles) != 1 || got.HotFiles[0].Name != "service.go" {
		t.Fatalf("hot files = %#v, want injected hot file", got.HotFiles)
	}
	if len(got.CrossPackageCalls) != 1 || got.CrossPackageCalls[0].Calls != 5 {
		t.Fatalf("cross package calls = %#v, want injected call pair", got.CrossPackageCalls)
	}
	if reader.ProjectLimits[projectID.String()] != 5 {
		t.Fatalf("project insight limit = %d, want 5", reader.ProjectLimits[projectID.String()])
	}
}

func TestGetInsightDrilldownUsesInjectedInsightReader(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	codeAnalysisAt := time.Date(2026, 6, 24, 11, 33, 0, 0, time.UTC)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess, codeAnalysisAt)

	selector := query.InsightSelector{Kind: "function", ID: "fn1"}
	key := memstore.InsightDrilldownKey(projectID.String(), selector)
	reader := &memstore.InsightFake{
		Drilldowns: map[string]*query.InsightDrilldown{
			key: {
				Kind:     "function",
				Title:    "Run",
				Subtitle: "Function call view",
				Outgoing: []query.DrilldownLink{{ID: "next", Name: "Next", Calls: 2}},
				Incoming: []query.DrilldownLink{{ID: "prev", Name: "Prev", Calls: 1}},
			},
		},
		DrilldownLimits: map[string]int{},
	}
	svc := NewService(NewGormRepository(db), config.GraphConfig{}).WithReadModel(serviceTestReadModel{insights: reader})

	got, err := svc.GetInsightDrilldown(context.Background(), projectID, ownerID, selector)
	if err != nil {
		t.Fatalf("GetInsightDrilldown returned error: %v", err)
	}
	if got.Kind != "function" || got.Title != "Run" || len(got.Outgoing) != 1 || got.Outgoing[0].Calls != 2 {
		t.Fatalf("drilldown = %#v, want injected drilldown", got)
	}
	if reader.DrilldownLimits[key] != 12 {
		t.Fatalf("drilldown limit = %d, want 12", reader.DrilldownLimits[key])
	}
}
