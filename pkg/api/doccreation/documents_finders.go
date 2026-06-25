package doccreation

import (
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

func (s *Service) findOwnedDocument(userID, documentID uuid.UUID) (*models.Document, error) {
	return s.findOwnedDocumentWithDB(s.db, userID, documentID)
}

func (s *Service) findOwnedDocumentWithDB(db *gorm.DB, userID, documentID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	err := db.Where("id = ?", documentID).
		Scopes(assets.Scope("").Own(userID).Gorm()).
		First(&doc).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	return &doc, nil
}

func (s *Service) findReadableDocument(userID, documentID uuid.UUID) (*models.Document, error) {
	return s.findReadableDocumentWithDB(s.db, userID, documentID)
}

func (s *Service) findReadableDocumentWithDB(db *gorm.DB, userID, documentID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	err := db.Table("documents").
		Select("documents.*").
		Joins("LEFT JOIN document_collaborators dco ON dco.document_id = documents.id AND dco.user_id = ?", userID).
		Where("documents.id = ? AND (documents.owner_id = ? OR dco.user_id IS NOT NULL)", documentID, userID).
		First(&doc).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	return &doc, nil
}

func (s *Service) findEditableDocumentWithDB(db *gorm.DB, userID, documentID uuid.UUID) (*models.Document, error) {
	if doc, err := s.findOwnedDocumentWithDB(db, userID, documentID); err == nil {
		return doc, nil
	} else if !errors.Is(err, ErrDocumentNotFound) {
		return nil, err
	}

	var role string
	err := db.Model(&models.DocumentCollaborator{}).
		Select("role").
		Where("document_id = ? AND user_id = ?", documentID, userID).
		Scan(&role).Error
	if err != nil {
		return nil, err
	}
	if role != models.DocumentCollaboratorEditor && role != models.DocumentCollaboratorOwner {
		return nil, ErrForbidden
	}
	return s.findReadableDocumentWithDB(db, userID, documentID)
}
