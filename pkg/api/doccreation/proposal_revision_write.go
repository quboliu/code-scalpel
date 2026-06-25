package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type appliedProposalRevisionWriteInput struct {
	userID       uuid.UUID
	application  pendingProposalApplication
	revisionMode appliedProposalRevisionMode
}

func (s *Service) writeAppliedProposalRevisionWithDB(
	tx *gorm.DB,
	input appliedProposalRevisionWriteInput,
) (appliedProposalResult, error) {
	proposal := input.application.proposal
	doc := input.application.doc

	revisionContext, err := s.proposalRevisionContextForProposalWithDB(tx, input.userID, proposal)
	if err != nil {
		return appliedProposalResult{}, err
	}

	revisionDraft := input.application.revisionDraft(input.userID)
	revision, err := s.createCurrentRevisionWithDB(
		tx,
		doc,
		revisionDraft.revisionInput(revisionContext, input.revisionMode),
		revisionDraft.documentUpdates(),
	)
	if err != nil {
		return appliedProposalResult{}, err
	}
	if err := markProposalAppliedWithDB(tx, proposal, revision.ID); err != nil {
		return appliedProposalResult{}, err
	}

	if err := tx.First(doc, "id = ?", doc.ID).Error; err != nil {
		return appliedProposalResult{}, err
	}
	return appliedProposalResult{
		proposal: proposal,
		revision: revision,
		doc:      doc,
	}, nil
}
