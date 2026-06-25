package doccreation

import (
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestBuildProposalPatchEnvelopeReadyIncludesMetadata(t *testing.T) {
	planID := uuid.New()
	sessionID := uuid.New()
	templateID := uuid.New()
	templateVersionID := uuid.New()
	diagramSetID := uuid.NewString()
	template := &templateVersionRecord{
		ID:           templateVersionID,
		TemplateID:   templateID,
		TemplateSlug: "engineering-note",
		TemplateName: "工程说明",
		VersionNo:    3,
	}

	envelope, err := buildProposalPatchEnvelope(proposalPatchEnvelopeInput{
		metadata: proposalPatchMetadata{
			operation:        models.DocumentProposalOpReplaceDocument,
			plan:             &models.DocCreationPlan{ID: planID, Goal: "生成工程说明"},
			sourceProjectIDs: []string{"project-1"},
			diagramSetIDs:    []string{diagramSetID},
			diagramUsages:    []map[string]any{{"diagram_set_id": diagramSetID}},
			template:         template,
			previewSource: proposalPreviewSource{
				generatedBy: "doc_creation_agent",
				sessionID:   &sessionID,
			},
		},
		preview:        "# Draft",
		markdownPatch:  markdownPatchDocument{Format: markdownPatchFormatV1},
		patchedPreview: "# Patched",
	})
	if err != nil {
		t.Fatalf("buildProposalPatchEnvelope: %v", err)
	}

	if envelope.proposalStatus != models.DocumentProposalStatusPending {
		t.Fatalf("proposalStatus = %s, want pending", envelope.proposalStatus)
	}
	if envelope.preview != "# Patched" {
		t.Fatalf("preview = %q, want patched preview", envelope.preview)
	}
	if envelope.patch["patch_status"] != "ready" {
		t.Fatalf("patch_status = %v, want ready", envelope.patch["patch_status"])
	}
	if envelope.patch["generated_by"] != "doc_creation_agent" {
		t.Fatalf("generated_by = %v, want doc_creation_agent", envelope.patch["generated_by"])
	}
	if envelope.patch["agent_session_id"] != sessionID.String() {
		t.Fatalf("agent_session_id = %v, want %s", envelope.patch["agent_session_id"], sessionID)
	}
	if envelope.patch["document_template_version_id"] != templateVersionID.String() ||
		envelope.patch["document_template_id"] != templateID.String() ||
		envelope.patch["document_template_slug"] != "engineering-note" ||
		envelope.patch["document_template_name"] != "工程说明" ||
		envelope.patch["document_template_version_no"] != 3 {
		t.Fatalf("template metadata = %+v, want template version %s", envelope.patch, templateVersionID)
	}
}

func TestBuildProposalPatchEnvelopeConflictKeepsOriginalPreview(t *testing.T) {
	envelope, err := buildProposalPatchEnvelope(proposalPatchEnvelopeInput{
		metadata: proposalPatchMetadata{
			operation:     models.DocumentProposalOpReplaceSection,
			plan:          &models.DocCreationPlan{ID: uuid.New(), Goal: "替换章节"},
			previewSource: proposalPreviewSource{generatedBy: "doc_creation_rule_based"},
		},
		preview:        "# Original",
		markdownPatch:  markdownPatchDocument{Format: markdownPatchFormatV1},
		patchedPreview: "# Patched",
		patchErr:       ErrProposalConflict,
	})
	if err != nil {
		t.Fatalf("buildProposalPatchEnvelope: %v", err)
	}

	if envelope.proposalStatus != models.DocumentProposalStatusConflicted {
		t.Fatalf("proposalStatus = %s, want conflicted", envelope.proposalStatus)
	}
	if envelope.preview != "# Original" {
		t.Fatalf("preview = %q, want original preview", envelope.preview)
	}
	if envelope.patch["patch_status"] != models.DocumentProposalStatusConflicted {
		t.Fatalf("patch_status = %v, want conflicted", envelope.patch["patch_status"])
	}
	if envelope.patch["conflict_reason"] != "target section not found" {
		t.Fatalf("conflict_reason = %v", envelope.patch["conflict_reason"])
	}
}
