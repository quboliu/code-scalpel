package doccreation

import (
	"errors"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

type proposalPatchEnvelopeInput struct {
	metadata       proposalPatchMetadata
	preview        string
	markdownPatch  markdownPatchDocument
	patchedPreview string
	patchErr       error
}

type proposalPatchMetadata struct {
	operation          string
	plan               *models.DocCreationPlan
	sourceProjectIDs   []string
	diagramSetIDs      []string
	diagramUsages      []map[string]any
	previewSource      proposalPreviewSource
	resolvedReferences []paradigmreference.ResolvedReference
}

type proposalPatchEnvelope struct {
	patch          map[string]any
	proposalStatus string
	preview        string
}

func buildProposalPatchEnvelope(input proposalPatchEnvelopeInput) (proposalPatchEnvelope, error) {
	envelope := proposalPatchEnvelope{
		patch:          input.metadata.patchFields(input.markdownPatch),
		proposalStatus: models.DocumentProposalStatusPending,
		preview:        input.preview,
	}
	if input.patchErr != nil {
		if !errors.Is(input.patchErr, ErrProposalConflict) {
			return proposalPatchEnvelope{}, input.patchErr
		}
		envelope.proposalStatus = models.DocumentProposalStatusConflicted
		envelope.patch["patch_status"] = models.DocumentProposalStatusConflicted
		envelope.patch["conflict_reason"] = "target section not found"
		return envelope, nil
	}

	envelope.preview = input.patchedPreview
	envelope.patch["patch_status"] = "ready"
	return envelope, nil
}

func (m proposalPatchMetadata) patchFields(markdownPatch markdownPatchDocument) map[string]any {
	patch := map[string]any{
		"operation_type":     m.operation,
		"goal":               m.plan.Goal,
		"plan_id":            m.plan.ID.String(),
		"source_project_ids": m.sourceProjectIDs,
		"diagram_set_ids":    m.diagramSetIDs,
		"diagram_usages":     m.diagramUsages,
		"namespace_chain":    proposalNamespaceChain(m.diagramSetIDs),
		"generated_by":       m.previewSource.generatedBy,
		"generated_at":       time.Now().UTC().Format(time.RFC3339),
		"markdown_patch":     markdownPatch,
	}
	if m.previewSource.sessionID != nil {
		patch["agent_session_id"] = m.previewSource.sessionID.String()
		patch["agent_skill_slug"] = docCreationAgentSkillSlug
	}
	if len(m.resolvedReferences) > 0 {
		patch["resolved_references"] = m.resolvedReferences
	}
	return patch
}
