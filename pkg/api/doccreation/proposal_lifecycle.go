package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func ensurePendingProposal(proposal *models.DocumentChangeProposal) error {
	if proposal == nil {
		return ErrProposalNotFound
	}
	if proposal.Status != models.DocumentProposalStatusPending {
		return ErrProposalFinalized
	}
	return nil
}

func (s *Service) markOwnedProposalConflicted(userID, proposalID uuid.UUID) error {
	proposal, err := s.findOwnedProposal(userID, proposalID)
	if err != nil {
		return err
	}
	return markProposalConflictedWithDB(s.db, proposal)
}

func markProposalConflictedWithDB(db *gorm.DB, proposal *models.DocumentChangeProposal) error {
	if proposal == nil {
		return ErrProposalNotFound
	}
	if proposal.Status == models.DocumentProposalStatusConflicted {
		return nil
	}
	if err := db.Model(proposal).Update("status", models.DocumentProposalStatusConflicted).Error; err != nil {
		return err
	}
	proposal.Status = models.DocumentProposalStatusConflicted
	return nil
}

func markProposalRejectedWithDB(db *gorm.DB, proposal *models.DocumentChangeProposal) error {
	if proposal == nil {
		return ErrProposalNotFound
	}
	if err := db.Model(proposal).Update("status", models.DocumentProposalStatusRejected).Error; err != nil {
		return err
	}
	proposal.Status = models.DocumentProposalStatusRejected
	return nil
}

func markProposalAppliedWithDB(db *gorm.DB, proposal *models.DocumentChangeProposal, revisionID uuid.UUID) error {
	if proposal == nil {
		return ErrProposalNotFound
	}
	if err := db.Model(proposal).Updates(map[string]any{
		"status":              models.DocumentProposalStatusApplied,
		"applied_revision_id": revisionID,
	}).Error; err != nil {
		return err
	}
	proposal.Status = models.DocumentProposalStatusApplied
	appliedRevisionID := revisionID
	proposal.AppliedRevisionID = &appliedRevisionID
	return nil
}
