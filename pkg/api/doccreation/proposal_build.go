package doccreation

import (
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type proposalBuildInput struct {
	userID           uuid.UUID
	plan             *models.DocCreationPlan
	doc              *models.Document
	currentRevision  *models.DocumentRevision
	template         *templateVersionRecord
	sourceProjectIDs []string
	diagramRefs      []diagramReference
	agentResult      *DocAgentResult
}

func buildDocumentChangeProposal(input proposalBuildInput) (models.DocumentChangeProposal, error) {
	operation := operationTypeForIntent(input.plan.OperationIntent)
	diagramSetIDs := diagramReferenceIDs(input.diagramRefs)
	diagramUsages := diagramUsagesForDiagramReferences(input.diagramRefs)
	previewSource := proposalPreviewSourceForBuild(input, operation)
	preview := previewSource.markdown

	evidenceRefs := generationEvidenceRefs(input.sourceProjectIDs, input.template, diagramSetIDs)
	preview = enrichProposalPreview(proposalPreviewEnrichmentInput{
		operation:    operation,
		preview:      preview,
		diagramRefs:  input.diagramRefs,
		evidenceRefs: evidenceRefs,
	})

	markdownPatch, patchedPreview, patchErr := buildMarkdownPatchForProposal(input.plan, input.doc, operation, preview, input.template, input.diagramRefs)
	patchEnvelope, err := buildProposalPatchEnvelope(proposalPatchEnvelopeInput{
		operation:        operation,
		plan:             input.plan,
		sourceProjectIDs: input.sourceProjectIDs,
		diagramSetIDs:    diagramSetIDs,
		diagramUsages:    diagramUsages,
		template:         input.template,
		previewSource:    previewSource,
		preview:          preview,
		markdownPatch:    markdownPatch,
		patchedPreview:   patchedPreview,
		patchErr:         patchErr,
	})
	if err != nil {
		return models.DocumentChangeProposal{}, err
	}

	var baseRevisionID *uuid.UUID
	if input.currentRevision != nil {
		baseRevisionID = &input.currentRevision.ID
	}
	return models.DocumentChangeProposal{
		DocumentID:      input.doc.ID,
		BaseRevisionID:  baseRevisionID,
		SessionID:       previewSource.sessionID,
		PlanID:          &input.plan.ID,
		Status:          patchEnvelope.proposalStatus,
		OperationType:   operation,
		PatchJSON:       mustMarshalMap(patchEnvelope.patch),
		PreviewMarkdown: patchEnvelope.preview,
		Summary:         proposalSummary(input.plan, operation),
		EvidenceRefs:    evidenceRefs,
		CreatedBy:       input.userID,
	}, nil
}
