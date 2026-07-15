package models

import (
	"reflect"
	"testing"
)

func TestParadigmExtractionJobTableNameColumnsAndIndexes(t *testing.T) {
	parsed := parseParadigmSchema(t, &ParadigmExtractionJob{})
	if parsed.Table != "paradigm_extraction_jobs" {
		t.Fatalf("table = %q, want paradigm_extraction_jobs", parsed.Table)
	}
	wantColumns := []string{
		"id", "asset_kind", "asset_id", "status", "error", "attempts", "created_at", "updated_at",
	}
	if !reflect.DeepEqual(parsed.DBNames, wantColumns) {
		t.Fatalf("columns = %v, want %v", parsed.DBNames, wantColumns)
	}

	indexes := parsed.ParseIndexes()
	if len(indexes) != 3 {
		t.Fatalf("indexes = %d, want exactly 3: %#v", len(indexes), indexes)
	}
	assertSchemaIndex(t, parsed, "idx_paradigm_extraction_jobs_asset_created", "", []string{
		"asset_kind", "asset_id", "created_at",
	})
	assertSchemaIndex(t, parsed, "idx_paradigm_extraction_jobs_status_created", "", []string{
		"status", "created_at",
	})
	assertSchemaIndex(t, parsed, "idx_paradigm_extraction_jobs_status_updated", "", []string{
		"status", "updated_at",
	})

	assetIndex := parsed.LookIndex("idx_paradigm_extraction_jobs_asset_created")
	if got := assetIndex.Fields[2].Sort; got != "desc" {
		t.Fatalf("asset recent index created_at sort = %q, want desc", got)
	}
}

func TestParadigmExtractionJobStatusValues(t *testing.T) {
	valid := []ParadigmExtractionJobStatus{
		ParadigmExtractionJobPending,
		ParadigmExtractionJobProcessing,
		ParadigmExtractionJobSuccess,
		ParadigmExtractionJobFailed,
		ParadigmExtractionJobSkippedUserEdited,
	}
	want := []string{"pending", "processing", "success", "failed", "skipped_user_edited"}
	for i, status := range valid {
		if !status.Valid() {
			t.Fatalf("status %q should be valid", status)
		}
		if string(status) != want[i] {
			t.Fatalf("status[%d] = %q, want %q", i, status, want[i])
		}
	}
	if ParadigmExtractionJobStatus("retrying").Valid() {
		t.Fatal("retrying should be invalid")
	}
	if !ParadigmExtractionJobPending.Active() || !ParadigmExtractionJobProcessing.Active() {
		t.Fatal("pending and processing should be active")
	}
	for _, status := range valid[2:] {
		if status.Active() {
			t.Fatalf("terminal status %q should not be active", status)
		}
	}
}
