package doccreation

import (
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ApplyProposal accepts a pending proposal and writes the next document revision.
func (s *Service) ApplyProposal(userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, *models.DocumentRevision, *models.Document, error) {
	var proposal *models.DocumentChangeProposal
	var revision *models.DocumentRevision
	var doc *models.Document

	err := s.db.Transaction(func(tx *gorm.DB) error {
		foundProposal, appliedRevision, appliedDoc, err := s.applyPendingProposalWithTx(
			tx,
			userID,
			proposalID,
			models.DocumentApplyModeConfirm,
			models.DocumentRevisionChangeAgentSuggestion,
		)
		if err != nil {
			return err
		}
		proposal = foundProposal
		revision = appliedRevision
		doc = appliedDoc
		return nil
	})
	if err != nil {
		if errors.Is(err, ErrProposalConflict) {
			if markErr := s.markOwnedProposalConflicted(userID, proposalID); markErr != nil {
				return proposal, nil, doc, markErr
			}
		}
		return proposal, nil, doc, err
	}
	return proposal, revision, doc, nil
}

type pendingProposalApplication struct {
	proposal     *models.DocumentChangeProposal
	doc          *models.Document
	nextMarkdown string
}

func (s *Service) applyPendingProposalWithTx(
	tx *gorm.DB,
	userID, proposalID uuid.UUID,
	applyMode, changeKind string,
) (*models.DocumentChangeProposal, *models.DocumentRevision, *models.Document, error) {
	application, err := s.preparePendingProposalApplicationWithDB(tx, userID, proposalID)
	if err != nil {
		return nil, nil, nil, err
	}
	return s.writeAppliedProposalRevisionWithDB(tx, appliedProposalRevisionWriteInput{
		userID:      userID,
		application: application,
		applyMode:   applyMode,
		changeKind:  changeKind,
	})
}

func (s *Service) preparePendingProposalApplicationWithDB(
	tx *gorm.DB,
	userID, proposalID uuid.UUID,
) (pendingProposalApplication, error) {
	foundProposal, err := s.findOwnedProposalWithDB(tx, userID, proposalID)
	if err != nil {
		return pendingProposalApplication{}, err
	}
	if err := ensurePendingProposal(foundProposal); err != nil {
		return pendingProposalApplication{}, err
	}

	doc, err := s.findOwnedDocumentWithDB(tx, userID, foundProposal.DocumentID)
	if err != nil {
		return pendingProposalApplication{}, err
	}
	if !sameUUIDPointer(foundProposal.BaseRevisionID, doc.CurrentRevisionID) {
		return pendingProposalApplication{}, ErrProposalConflict
	}

	nextMarkdown, err := applyProposalMarkdownPatch(doc.Markdown, foundProposal.PatchJSON, foundProposal.PreviewMarkdown)
	if err != nil {
		return pendingProposalApplication{}, err
	}
	if strings.TrimSpace(nextMarkdown) == "" {
		return pendingProposalApplication{}, ErrInvalidRequest
	}
	return pendingProposalApplication{
		proposal:     foundProposal,
		doc:          doc,
		nextMarkdown: nextMarkdown,
	}, nil
}

// RejectProposal marks a pending proposal as rejected.
func (s *Service) RejectProposal(userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, error) {
	proposal, err := s.findOwnedProposal(userID, proposalID)
	if err != nil {
		return nil, err
	}
	if err := ensurePendingProposal(proposal); err != nil {
		return nil, err
	}
	return proposal, markProposalRejectedWithDB(s.db, proposal)
}
