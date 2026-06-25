package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type planProposalDraft struct {
	plan            *models.DocCreationPlan
	doc             *models.Document
	currentRevision *models.DocumentRevision
	proposal        models.DocumentChangeProposal
}

func (s *Service) preparePlanProposalDraftWithDB(tx *gorm.DB, userID uuid.UUID, plan *models.DocCreationPlan, agentResult *DocAgentResult) (planProposalDraft, error) {
	generationContext, err := s.preparePlanGenerationContextWithDB(tx, userID, plan)
	if err != nil {
		return planProposalDraft{}, err
	}

	targetDocument, err := s.materializePlanTargetDocumentWithDB(tx, userID, plan)
	if err != nil {
		return planProposalDraft{}, err
	}

	template, err := s.resolvePlanWritingParadigmWithDB(tx, userID, plan, targetDocument.doc)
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
	}, nil
}
