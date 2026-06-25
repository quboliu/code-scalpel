package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type generatePlanWithDBInput struct {
	userID      uuid.UUID
	planID      uuid.UUID
	agentResult *DocAgentResult
}

type generatePlanWithDBResult struct {
	plan            *models.DocCreationPlan
	doc             *models.Document
	currentRevision *models.DocumentRevision
	proposal        models.DocumentChangeProposal
}

func (s *Service) generatePlanWithDB(tx *gorm.DB, input generatePlanWithDBInput) (generatePlanWithDBResult, error) {
	plan, err := s.findOwnedPlanWithDB(tx, input.userID, input.planID)
	if err != nil {
		return generatePlanWithDBResult{}, err
	}

	generationContext, err := s.preparePlanGenerationContextWithDB(tx, input.userID, plan)
	if err != nil {
		return generatePlanWithDBResult{}, err
	}

	doc, currentRevision, err := s.preparePlanTargetDocumentWithDB(tx, input.userID, plan)
	if err != nil {
		return generatePlanWithDBResult{}, err
	}

	proposal, err := buildDocumentChangeProposal(proposalBuildInput{
		userID:           input.userID,
		plan:             plan,
		doc:              doc,
		currentRevision:  currentRevision,
		template:         generationContext.template,
		sourceProjectIDs: generationContext.sourceProjectIDs,
		diagramRefs:      generationContext.diagramRefs,
		agentResult:      input.agentResult,
	})
	if err != nil {
		return generatePlanWithDBResult{}, err
	}

	execution, err := s.executeGeneratedProposalWithDB(tx, generatedProposalExecutionInput{
		userID:   input.userID,
		plan:     plan,
		doc:      doc,
		proposal: proposal,
	})
	if err != nil {
		return generatePlanWithDBResult{}, err
	}
	if execution.appliedRevision != nil {
		currentRevision = execution.appliedRevision
	}
	return generatePlanWithDBResult{
		plan:            plan,
		doc:             execution.doc,
		currentRevision: currentRevision,
		proposal:        execution.proposal,
	}, nil
}
