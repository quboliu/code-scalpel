package agent

import (
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestBuildSkillRuntimeVarsUsesInputDeckDefaultsAndFallbacks(t *testing.T) {
	sessionID := uuid.New()
	diagramSetID := uuid.New()
	diagramSetVersionID := uuid.New()

	vars := buildSkillRuntimeVars(
		"project-123",
		sessionID,
		&models.Skill{
			DiagramSetID:        &diagramSetID,
			DiagramSetVersionID: &diagramSetVersionID,
		},
		`{"goal":"生成报告","source_job_id":"job-123","parent_artifact_id":"artifact-456"}`,
		nil,
	)

	want := map[string]string{
		"project_id":             "project-123",
		"session_id":             sessionID.String(),
		"goal":                   "生成报告",
		"source_job_id":          "job-123",
		"parent_artifact_id":     "artifact-456",
		"diagram_set_id":         diagramSetID.String(),
		"diagram_set_version_id": diagramSetVersionID.String(),
		"reference_document_ids": "",
		"output_language":        "zh",
	}
	for key, wantValue := range want {
		if vars[key] != wantValue {
			t.Fatalf("%s = %q, want %q", key, vars[key], wantValue)
		}
	}
}

func TestBuildSkillRuntimeVarsOptionsOverrideDeckDefaults(t *testing.T) {
	sessionID := uuid.New()
	deckDiagramSetID := uuid.New()
	deckDiagramSetVersionID := uuid.New()
	optionDiagramSetID := uuid.New()
	optionDiagramSetVersionID := uuid.New()

	vars := buildSkillRuntimeVars(
		"project-123",
		sessionID,
		&models.Skill{
			DiagramSetID:        &deckDiagramSetID,
			DiagramSetVersionID: &deckDiagramSetVersionID,
		},
		`{"output_language":"en"}`,
		map[string]string{
			"diagram_set_id":         optionDiagramSetID.String(),
			"diagram_set_version_id": optionDiagramSetVersionID.String(),
			"reference_document_ids": "doc-a,doc-b",
		},
	)

	if vars["diagram_set_id"] != optionDiagramSetID.String() {
		t.Fatalf("diagram_set_id = %q, want option value", vars["diagram_set_id"])
	}
	if vars["diagram_set_version_id"] != optionDiagramSetVersionID.String() {
		t.Fatalf("diagram_set_version_id = %q, want option value", vars["diagram_set_version_id"])
	}
	if vars["reference_document_ids"] != "doc-a,doc-b" {
		t.Fatalf("reference_document_ids = %q", vars["reference_document_ids"])
	}
	if vars["output_language"] != "en" {
		t.Fatalf("output_language = %q, want en", vars["output_language"])
	}
}
