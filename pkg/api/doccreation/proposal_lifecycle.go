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

type proposalFinalization struct {
	status            string
	appliedRevisionID *uuid.UUID
	noopWhenCurrent   bool
}

func conflictedProposalFinalization() proposalFinalization {
	return proposalFinalization{
		status:          models.DocumentProposalStatusConflicted,
		noopWhenCurrent: true,
	}
}

func rejectedProposalFinalization() proposalFinalization {
	return proposalFinalization{status: models.DocumentProposalStatusRejected}
}

func appliedProposalFinalization(revisionID uuid.UUID) proposalFinalization {
	appliedRevisionID := revisionID
	return proposalFinalization{
		status:            models.DocumentProposalStatusApplied,
		appliedRevisionID: &appliedRevisionID,
	}
}

func (f proposalFinalization) applyWithDB(db *gorm.DB, proposal *models.DocumentChangeProposal) error {
	if proposal == nil {
		return ErrProposalNotFound
	}
	if f.noopWhenCurrent && proposal.Status == f.status {
		return nil
	}
	if err := db.Model(proposal).Updates(f.updates()).Error; err != nil {
		return err
	}
	f.applyInMemory(proposal)
	return nil
}

func (f proposalFinalization) updates() map[string]any {
	updates := map[string]any{"status": f.status}
	if f.appliedRevisionID != nil {
		updates["applied_revision_id"] = *f.appliedRevisionID
	}
	return updates
}

func (f proposalFinalization) applyInMemory(proposal *models.DocumentChangeProposal) {
	proposal.Status = f.status
	if f.appliedRevisionID != nil {
		appliedRevisionID := *f.appliedRevisionID
		proposal.AppliedRevisionID = &appliedRevisionID
	}
}

func markProposalConflictedWithDB(db *gorm.DB, proposal *models.DocumentChangeProposal) error {
	return conflictedProposalFinalization().applyWithDB(db, proposal)
}

func markProposalRejectedWithDB(db *gorm.DB, proposal *models.DocumentChangeProposal) error {
	return rejectedProposalFinalization().applyWithDB(db, proposal)
}

func markProposalAppliedWithDB(db *gorm.DB, proposal *models.DocumentChangeProposal, revisionID uuid.UUID) error {
	return appliedProposalFinalization(revisionID).applyWithDB(db, proposal)
}
