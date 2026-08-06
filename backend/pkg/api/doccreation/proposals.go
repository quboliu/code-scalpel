package doccreation

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ListProposals lists proposals for an owned document.
func (s *Service) ListProposals(userID, documentID uuid.UUID) ([]models.DocumentChangeProposal, int64, error) {
	doc, err := s.findOwnedDocument(userID, documentID)
	if err != nil {
		return nil, 0, err
	}

	proposals, err := s.repo.ListProposalsByDocument(context.Background(), doc.ID)
	if err != nil {
		return nil, 0, err
	}
	return proposals, int64(len(proposals)), nil
}

func (s *Service) findOwnedProposal(userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, error) {
	return s.findOwnedProposalWithRepo(s.repo, userID, proposalID)
}

func (s *Service) findOwnedProposalWithRepo(repo Repository, userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, error) {
	proposal, err := repo.FindOwnedProposal(context.Background(), proposalID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProposalNotFound
		}
		return nil, err
	}
	return proposal, nil
}
