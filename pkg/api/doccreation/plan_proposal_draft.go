package doccreation

import (
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type planProposalDraft struct {
	plan            *models.DocCreationPlan
	doc             *models.Document
	currentRevision *models.DocumentRevision
	proposal        models.DocumentChangeProposal
	createdDocument bool
}

func (s *Service) preparePlanProposalDraftWithRepo(repo Repository, userID uuid.UUID, plan *models.DocCreationPlan, agentResult *DocAgentResult) (planProposalDraft, error) {
	generationContext, err := s.preparePlanGenerationContextWithRepo(repo, userID, plan)
	if err != nil {
		return planProposalDraft{}, err
	}

	targetDocument, err := s.materializePlanTargetDocumentWithRepo(repo, userID, plan)
	if err != nil {
		return planProposalDraft{}, err
	}

	template, err := s.resolvePlanWritingParadigmWithRepo(repo, userID, plan, targetDocument.doc)
	if err != nil {
		return planProposalDraft{}, err
	}

	proposal, err := buildDocumentChangeProposal(proposalBuildInput{
		userID:           userID,
		plan:             plan,
		doc:              targetDocument.doc,
		currentRevision:  targetDocument.currentRevision,
		template:         template,
		sourceProjectIDs: generationContext.sourceProjectIDs,
		diagramRefs:      generationContext.diagramRefs,
		agentResult:      agentResult,
	})
	if err != nil {
		return planProposalDraft{}, err
	}

	return planProposalDraft{
		plan:            plan,
		doc:             targetDocument.doc,
		currentRevision: targetDocument.currentRevision,
		proposal:        proposal,
		createdDocument: targetDocument.createdDocument,
	}, nil
}
