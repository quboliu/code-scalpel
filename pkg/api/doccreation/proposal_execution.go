package doccreation

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type generatedProposalExecutionInput struct {
	userID uuid.UUID
	draft  planProposalDraft
}

type generatedProposalExecutionResult struct {
	proposal        models.DocumentChangeProposal
	doc             *models.Document
	currentRevision *models.DocumentRevision
}

func (s *Service) executeGeneratedProposalWithRepo(repo Repository, input generatedProposalExecutionInput) (generatedProposalExecutionResult, error) {
	proposal := input.draft.proposal
	if err := repo.CreateProposal(context.Background(), &proposal); err != nil {
		return generatedProposalExecutionResult{}, err
	}
	if err := s.persistTraceGraphForProposalWithRepo(repo, input.userID, &proposal); err != nil {
		return generatedProposalExecutionResult{}, err
	}

	result := generatedProposalExecutionResult{
		proposal:        proposal,
		doc:             input.draft.doc,
		currentRevision: input.draft.currentRevision,
	}
	if input.draft.plan.ApplyMode != models.DocumentApplyModeAuto {
		return result, nil
	}

	applied, err := s.applyPendingProposalWithRepo(
		repo,
		input.userID,
		proposal.ID,
		autoAppliedProposalRevisionMode(),
	)
	if err != nil {
		return generatedProposalExecutionResult{}, err
	}
	return applied.withGeneratedExecutionResult(result), nil
}
