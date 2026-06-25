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

	draft, err := s.preparePlanProposalDraftWithDB(tx, input.userID, plan, input.agentResult)
	if err != nil {
		return generatePlanWithDBResult{}, err
	}

	execution, err := s.executeGeneratedProposalWithDB(tx, generatedProposalExecutionInput{
		userID: input.userID,
		draft:  draft,
	})
	if err != nil {
		return generatePlanWithDBResult{}, err
	}
	return generatePlanWithDBResult{
		plan:            draft.plan,
		doc:             execution.doc,
		currentRevision: execution.currentRevision,
		proposal:        execution.proposal,
	}, nil
}
