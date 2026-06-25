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
	// replace_range：preview 是"选区替换片段"，跳过整文后处理（否则会把图表块/
	// 引用脚注塞进一句话的替换里，splice 后污染选区）（codex 复审 P1）。
	if operation != models.DocumentProposalOpReplaceRange {
		preview = ensureDiagramBlocksInMarkdown(preview, input.diagramRefs)
		preview = ensureCitationFootnotesInMarkdown(preview, evidenceRefs)
	}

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
