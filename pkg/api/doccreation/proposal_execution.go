package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"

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

func (s *Service) executeGeneratedProposalWithDB(tx *gorm.DB, input generatedProposalExecutionInput) (generatedProposalExecutionResult, error) {
	proposal := input.draft.proposal
	if err := tx.Create(&proposal).Error; err != nil {
		return generatedProposalExecutionResult{}, err
	}
	if err := s.persistTraceGraphForProposalWithDB(tx, input.userID, &proposal); err != nil {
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

	appliedProposal, appliedRevision, appliedDoc, err := s.applyPendingProposalWithTx(
		tx,
		input.userID,
		proposal.ID,
		models.DocumentApplyModeAuto,
		models.DocumentRevisionChangeAgentAutoApply,
	)
	if err != nil {
		return generatedProposalExecutionResult{}, err
	}
	result.proposal = *appliedProposal
	result.doc = appliedDoc
	result.currentRevision = appliedRevision
	return result, nil
}
