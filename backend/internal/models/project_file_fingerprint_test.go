package models

import (
	"reflect"
	"strings"
	"testing"
)

func TestProjectFileFingerprintTableName(t *testing.T) {
	if got := (ProjectFileFingerprint{}).TableName(); got != "project_file_fingerprints" {
		t.Fatalf("TableName() = %q, want project_file_fingerprints", got)
	}
}

func TestProjectFileFingerprintColumnTagsAndUniqueConstraint(t *testing.T) {
	want := []string{
		"id",
		"project_id",
		"file_path",
		"language",
		"content_hash",
		"last_seen_at",
		"last_analyzed_at",
		"last_analyzed_run",
		"schema_version",
		"created_at",
		"updated_at",
	}

	typ := reflect.TypeOf(ProjectFileFingerprint{})
	for _, column := range want {
		if !hasGormColumn(typ, column) {
			t.Fatalf("ProjectFileFingerprint missing gorm column tag %q", column)
		}
	}

	if !hasUniqueConstraint(typ, "ProjectID", "uq_fingerprint_project_file") {
		t.Fatalf("ProjectID missing uq_fingerprint_project_file unique index")
	}
	if !hasUniqueConstraint(typ, "FilePath", "uq_fingerprint_project_file") {
		t.Fatalf("FilePath missing uq_fingerprint_project_file unique index")
	}
}

func hasUniqueConstraint(typ reflect.Type, fieldName, indexName string) bool {
	field, ok := typ.FieldByName(fieldName)
	if !ok {
		return false
	}
	return strings.Contains(field.Tag.Get("gorm"), "uniqueIndex:"+indexName)
}
