package doccreation

import (
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestDocumentRevisionWithDefaultsFillsEmptyFields(t *testing.T) {
	revision := documentRevisionWithDefaults(models.DocumentRevision{
		ChangeKind: models.DocumentRevisionChangeManual,
	})

	if revision.PatchJSON != "{}" {
		t.Fatalf("patch json = %q, want {}", revision.PatchJSON)
	}
	if revision.SourceProjectIDs != "[]" {
		t.Fatalf("source project ids = %q, want []", revision.SourceProjectIDs)
	}
	if revision.DiagramUsages != "[]" {
		t.Fatalf("diagram usages = %q, want []", revision.DiagramUsages)
	}
	if revision.ApplyMode != models.DocumentApplyModeConfirm {
		t.Fatalf("apply mode = %q, want confirm", revision.ApplyMode)
	}
}

func TestDocumentRevisionWithDefaultsKeepsExplicitFields(t *testing.T) {
	revision := documentRevisionWithDefaults(models.DocumentRevision{
		PatchJSON:        `{"source":"proposal"}`,
		SourceProjectIDs: `["project-1"]`,
		DiagramUsages:    `[{"diagram_set_id":"diagram-1"}]`,
		ApplyMode:        models.DocumentApplyModeAuto,
		ChangeKind:       models.DocumentRevisionChangeAgentAutoApply,
	})

	if revision.PatchJSON != `{"source":"proposal"}` {
		t.Fatalf("patch json = %q, want explicit value", revision.PatchJSON)
	}
	if revision.SourceProjectIDs != `["project-1"]` {
		t.Fatalf("source project ids = %q, want explicit value", revision.SourceProjectIDs)
	}
	if revision.DiagramUsages != `[{"diagram_set_id":"diagram-1"}]` {
		t.Fatalf("diagram usages = %q, want explicit value", revision.DiagramUsages)
	}
	if revision.ApplyMode != models.DocumentApplyModeAuto {
		t.Fatalf("apply mode = %q, want auto", revision.ApplyMode)
	}
}
