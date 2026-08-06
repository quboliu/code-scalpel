//go:build mvp_gate
// +build mvp_gate

package e2e

import (
	"context"
	"reflect"
	"testing"
	"time"
)

func TestV1_1_MvpGate_GinPipeline(t *testing.T) {
	skipIfNoMvpGateInfra(t)
	requireMvpGateIncrementalMode(t, true)

	projectID := mustMvpGateProjectID(t)
	db := mustOpenMvpGatePostgres(t)
	neoClient := mustOpenMvpGateNeo4jClient(t)
	c := newMvpGateAPIClient(t)

	runStart := time.Now().UTC()
	jobID := triggerAnalysisJob(t, c, projectID)

	waitForJobCompletion(t, c, projectID, jobID)
	graphStatus, err := waitForLatestAnalysisRunCompleted(db, jobID, 5*time.Minute)
	if err != nil {
		t.Fatalf("wait for analysis_runs failed: %v", err)
	}
	if graphStatus != "completed" {
		t.Fatalf("analysis run graph_write_status=%q", graphStatus)
	}

	ctx := context.Background()
	packageCount, err := queryPackageNodeCount(ctx, neoClient, projectID)
	if err != nil {
		t.Fatalf("count package nodes: %v", err)
	}
	if packageCount < 5 {
		t.Fatalf("package nodes too few: got %d, want >= 5", packageCount)
	}

	callsCount, err := queryCallsEdgeCount(ctx, neoClient, projectID)
	if err != nil {
		t.Fatalf("count CALLS edges: %v", err)
	}
	if callsCount < 100 {
		t.Fatalf("CALLS edges too few: got %d, want >= 100", callsCount)
	}

	relTypes, err := queryRelationTypes(ctx, neoClient, projectID)
	if err != nil {
		t.Fatalf("query relation types: %v", err)
	}
	if len(relTypes) == 0 {
		t.Fatal("relation types should not be empty")
	}
	allowedTypes := canonicalRelationTypes()
	for _, relType := range relTypes {
		if _, ok := allowedTypes[relType]; !ok {
			t.Fatalf("relation type %q is not in canonical 17-item vocabulary", relType)
		}
	}

	fingerprintRows, err := queryProjectFingerprintRows(db, projectID)
	if err != nil {
		t.Fatalf("query project_file_fingerprints: %v", err)
	}
	if len(fingerprintRows) < 10 {
		t.Fatalf("project_file_fingerprints too few: got %d, want >= 10", len(fingerprintRows))
	}
	for path, lastSeenAt := range fingerprintRows {
		if lastSeenAt.Before(runStart) {
			t.Fatalf("last_seen_at for %q is before run start: %v < %v", path, lastSeenAt, runStart)
		}
	}
}

func TestV1_1_MvpGate_v1_0_Compat(t *testing.T) {
	skipIfNoMvpGateInfra(t)
	requireMvpGateIncrementalMode(t, false)

	projectID := mustMvpGateProjectID(t)
	db := mustOpenMvpGatePostgres(t)
	neoClient := mustOpenMvpGateNeo4jClient(t)
	c := newMvpGateAPIClient(t)

	beforeFingerprintRows, err := queryProjectFingerprintRows(db, projectID)
	if err != nil {
		t.Fatalf("query project_file_fingerprints before run: %v", err)
	}

	jobID := triggerAnalysisJob(t, c, projectID)
	waitForJobCompletion(t, c, projectID, jobID)

	analysisRunCount, err := countAnalysisRunsByJobID(db, jobID)
	if err != nil {
		t.Fatalf("query analysis_runs by job_id: %v", err)
	}
	if analysisRunCount != 0 {
		t.Fatalf("analysis_runs should stay 0 in v1.0 path, got %d", analysisRunCount)
	}

	callsCount, err := queryCallsEdgeCount(context.Background(), neoClient, projectID)
	if err != nil {
		t.Fatalf("query CALLS edges: %v", err)
	}
	if callsCount < 100 {
		t.Fatalf("v1.0 path should still write graph: got %d CALLS edges, want >= 100", callsCount)
	}

	afterFingerprintRows, err := queryProjectFingerprintRows(db, projectID)
	if err != nil {
		t.Fatalf("query project_file_fingerprints after run: %v", err)
	}
	if !reflect.DeepEqual(beforeFingerprintRows, afterFingerprintRows) {
		t.Fatalf("project_file_fingerprints changed under v1.0 path (last_seen_at should stay unchanged)")
	}
}
