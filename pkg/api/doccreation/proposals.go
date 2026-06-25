package doccreation

import (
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

	var proposals []models.DocumentChangeProposal
	if err := s.db.Where("document_id = ?", doc.ID).Order("created_at DESC").Find(&proposals).Error; err != nil {
		return nil, 0, err
	}
	return proposals, int64(len(proposals)), nil
}

func (s *Service) findOwnedProposal(userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, error) {
	return s.findOwnedProposalWithDB(s.db, userID, proposalID)
}

func (s *Service) findOwnedProposalWithDB(db *gorm.DB, userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, error) {
	var proposal models.DocumentChangeProposal
	err := db.Joins("JOIN documents d ON d.id = document_change_proposals.document_id").
		Where("document_change_proposals.id = ? AND d.owner_id = ?", proposalID, userID).
		First(&proposal).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProposalNotFound
		}
		return nil, err
	}
	return &proposal, nil
}
