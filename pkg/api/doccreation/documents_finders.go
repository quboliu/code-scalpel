package doccreation

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func (s *Service) findOwnedDocument(userID, documentID uuid.UUID) (*models.Document, error) {
	return s.findOwnedDocumentWithRepo(s.repo, userID, documentID)
}

func (s *Service) findOwnedDocumentWithRepo(repo Repository, userID, documentID uuid.UUID) (*models.Document, error) {
	doc, err := repo.FindOwnedDocument(context.Background(), documentID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	return doc, nil
}

func (s *Service) findReadableDocument(userID, documentID uuid.UUID) (*models.Document, error) {
	return s.findReadableDocumentWithRepo(s.repo, userID, documentID)
}

func (s *Service) findReadableDocumentWithRepo(repo Repository, userID, documentID uuid.UUID) (*models.Document, error) {
	doc, err := repo.FindReadableDocument(context.Background(), documentID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	return doc, nil
}

func (s *Service) findEditableDocumentWithRepo(repo Repository, userID, documentID uuid.UUID) (*models.Document, error) {
	if doc, err := s.findOwnedDocumentWithRepo(repo, userID, documentID); err == nil {
		return doc, nil
	} else if !errors.Is(err, ErrDocumentNotFound) {
		return nil, err
	}

	role, err := repo.FindDocumentCollaboratorRole(context.Background(), documentID, userID)
	if err != nil {
		return nil, err
	}
	if role != models.DocumentCollaboratorEditor && role != models.DocumentCollaboratorOwner {
		return nil, ErrForbidden
	}
	return s.findReadableDocumentWithRepo(repo, userID, documentID)
}
