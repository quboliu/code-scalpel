package models

import (
	"reflect"
	"strings"
	"testing"
)

func TestAnalysisRunTableName(t *testing.T) {
	if got := (AnalysisRun{}).TableName(); got != "analysis_runs" {
		t.Fatalf("TableName() = %q, want analysis_runs", got)
	}
}

func TestAnalysisRunColumnTagsMatchMigration(t *testing.T) {
	want := []string{
		"id",
		"project_id",
		"job_id",
		"source_version",
		"update_decision",
		"graph_write_status",
		"fidelity_tier",
		"analyzer_key",
		"analysis_stage",
		"failure_class",
		"failure_stage",
		"capability_manifest",
		"diagnostics_json",
		"started_at",
		"completed_at",
		"fingerprints_saved_at",
		"error_message",
		"created_at",
		"updated_at",
	}

	typ := reflect.TypeOf(AnalysisRun{})
	for _, column := range want {
		if !hasGormColumn(typ, column) {
			t.Fatalf("AnalysisRun missing gorm column tag %q", column)
		}
	}
}

func hasGormColumn(typ reflect.Type, column string) bool {
	for i := 0; i < typ.NumField(); i++ {
		tag := typ.Field(i).Tag.Get("gorm")
		for _, part := range strings.Split(tag, ";") {
			if part == "column:"+column {
				return true
			}
		}
	}
	return false
}
