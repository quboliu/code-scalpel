package doccreation

import (
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestProposalRevisionContextWithRevisionMetadata(t *testing.T) {
	templateVersionID := uuid.New()
	revision := proposalRevisionContext{
		sourceProjectIDs:          []string{"project-1", "project-2"},
		documentTemplateVersionID: &templateVersionID,
		diagramUsages:             `[{"diagram_set_id":"diagram-1"}]`,
	}.withRevisionMetadata(models.DocumentRevision{
		Summary: "base fields stay intact",
	})

	sourceProjectIDs := storedStringArray(revision.SourceProjectIDs)
	if len(sourceProjectIDs) != 2 || sourceProjectIDs[0] != "project-1" || sourceProjectIDs[1] != "project-2" {
		t.Fatalf("source project ids = %v, want project metadata", sourceProjectIDs)
	}
	if revision.DocumentTemplateVersionID == nil || *revision.DocumentTemplateVersionID != templateVersionID {
		t.Fatalf("document template version id = %v, want %s", revision.DocumentTemplateVersionID, templateVersionID)
	}
	if revision.DiagramUsages != `[{"diagram_set_id":"diagram-1"}]` {
		t.Fatalf("diagram usages = %q, want context diagram usages", revision.DiagramUsages)
	}
	if revision.Summary != "base fields stay intact" {
		t.Fatalf("summary = %q, want existing revision field preserved", revision.Summary)
	}
}

func TestProposalRevisionContextWithRevisionMetadataDefaultsEmptyContext(t *testing.T) {
	revision := proposalRevisionContext{}.withRevisionMetadata(models.DocumentRevision{})

	if revision.SourceProjectIDs != "[]" {
		t.Fatalf("source project ids = %q, want []", revision.SourceProjectIDs)
	}
	if revision.DiagramUsages != "[]" {
		t.Fatalf("diagram usages = %q, want []", revision.DiagramUsages)
	}
	if revision.DocumentTemplateVersionID != nil {
		t.Fatalf("document template version id = %v, want nil", revision.DocumentTemplateVersionID)
	}
}
