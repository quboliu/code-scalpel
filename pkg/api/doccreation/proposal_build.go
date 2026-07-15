package doccreation

import (
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

type proposalBuildInput struct {
	userID                   uuid.UUID
	plan                     *models.DocCreationPlan
	doc                      *models.Document
	currentRevision          *models.DocumentRevision
	template                 *templateVersionRecord
	sourceProjectIDs         []string
	diagramRefs              []diagramReference
	agentResult              *DocAgentResult
	paradigmReferenceContext paradigmreference.Result
}

func buildDocumentChangeProposal(input proposalBuildInput) (models.DocumentChangeProposal, error) {
	if input.agentResult != nil && len(input.agentResult.ParadigmReferenceContext.ResolvedReferences) > 0 {
		input.paradigmReferenceContext = input.agentResult.ParadigmReferenceContext
	}
	patchPreparation := prepareProposalPatch(input)
	patchEnvelope, err := buildProposalPatchEnvelope(patchPreparation.envelopeInput(input))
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
		SessionID:       patchPreparation.previewSource.sessionID,
		PlanID:          &input.plan.ID,
		Status:          patchEnvelope.proposalStatus,
		OperationType:   patchPreparation.operation,
		PatchJSON:       mustMarshalMap(patchEnvelope.patch),
		PreviewMarkdown: patchEnvelope.preview,
		Summary:         proposalSummary(input.plan, patchPreparation.operation),
		EvidenceRefs:    patchPreparation.evidenceRefs,
		CreatedBy:       input.userID,
	}, nil
}
