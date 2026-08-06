package doccreation

import (
	"context"

	"github.com/google/uuid"
)

type appliedProposalRevisionWriteInput struct {
	userID       uuid.UUID
	application  pendingProposalApplication
	revisionMode appliedProposalRevisionMode
}

func (s *Service) writeAppliedProposalRevisionWithRepo(
	repo Repository,
	input appliedProposalRevisionWriteInput,
) (appliedProposalResult, error) {
	proposal := input.application.proposal
	doc := input.application.doc

	revisionContext, err := s.proposalRevisionContextForProposalWithRepo(repo, input.userID, proposal)
	if err != nil {
		return appliedProposalResult{}, err
	}

	revisionDraft := input.application.revisionDraft(input.userID)
	currentDraft := revisionDraft.currentRevisionDraft(revisionContext, input.revisionMode)
	revision, err := s.createCurrentRevisionWithRepo(repo, doc, currentDraft)
	if err != nil {
		return appliedProposalResult{}, err
	}
	if err := markProposalAppliedWithRepo(repo, proposal, revision.ID); err != nil {
		return appliedProposalResult{}, err
	}

	reloaded, err := repo.FindDocumentByID(context.Background(), doc.ID)
	if err != nil {
		return appliedProposalResult{}, err
	}
	*doc = *reloaded
	return appliedProposalResult{
		proposal: proposal,
		revision: revision,
		doc:      doc,
	}, nil
}
