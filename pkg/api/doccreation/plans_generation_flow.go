package doccreation

import (
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type generatePlanWithRepoInput struct {
	userID      uuid.UUID
	planID      uuid.UUID
	agentResult *DocAgentResult
}

type generatePlanWithRepoResult struct {
	plan            *models.DocCreationPlan
	doc             *models.Document
	currentRevision *models.DocumentRevision
	proposal        models.DocumentChangeProposal
	createdDocument bool
}

func (s *Service) generatePlanWithRepo(repo Repository, input generatePlanWithRepoInput) (generatePlanWithRepoResult, error) {
	plan, err := s.findOwnedPlanWithRepo(repo, input.userID, input.planID)
	if err != nil {
		return generatePlanWithRepoResult{}, err
	}

	draft, err := s.preparePlanProposalDraftWithRepo(repo, input.userID, plan, input.agentResult)
	if err != nil {
		return generatePlanWithRepoResult{}, err
	}

	execution, err := s.executeGeneratedProposalWithRepo(repo, generatedProposalExecutionInput{
		userID: input.userID,
		draft:  draft,
	})
	if err != nil {
		return generatePlanWithRepoResult{}, err
	}
	return generatePlanWithRepoResult{
		plan:            draft.plan,
		doc:             execution.doc,
		currentRevision: execution.currentRevision,
		proposal:        execution.proposal,
		createdDocument: draft.createdDocument,
	}, nil
}
