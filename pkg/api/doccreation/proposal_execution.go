package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type generatedProposalExecutionInput struct {
	userID   uuid.UUID
	plan     *models.DocCreationPlan
	doc      *models.Document
	proposal models.DocumentChangeProposal
}

type generatedProposalExecutionResult struct {
	proposal        models.DocumentChangeProposal
	doc             *models.Document
	appliedRevision *models.DocumentRevision
}

func (s *Service) executeGeneratedProposalWithDB(tx *gorm.DB, input generatedProposalExecutionInput) (generatedProposalExecutionResult, error) {
	proposal := input.proposal
	if err := tx.Create(&proposal).Error; err != nil {
		return generatedProposalExecutionResult{}, err
	}
	if err := s.persistTraceGraphForProposalWithDB(tx, input.userID, &proposal); err != nil {
		return generatedProposalExecutionResult{}, err
	}

	result := generatedProposalExecutionResult{
		proposal: proposal,
		doc:      input.doc,
	}
	if input.plan.ApplyMode != models.DocumentApplyModeAuto {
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
	result.appliedRevision = appliedRevision
	return result, nil
}
