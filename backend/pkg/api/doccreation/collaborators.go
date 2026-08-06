package doccreation

import (
	"context"
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func (s *Service) ListCollaborators(userID, documentID uuid.UUID) ([]models.DocumentCollaborator, error) {
	if _, err := s.findReadableDocument(userID, documentID); err != nil {
		return nil, err
	}
	collaborators, err := s.repo.ListCollaboratorsByDocument(context.Background(), documentID)
	if err != nil {
		return nil, err
	}
	return collaborators, nil
}

func (s *Service) AddCollaborator(userID, documentID uuid.UUID, req UpsertCollaboratorRequest) (*models.DocumentCollaborator, error) {
	if _, err := s.findOwnedDocument(userID, documentID); err != nil {
		return nil, err
	}
	collaboratorUserID, err := uuid.Parse(strings.TrimSpace(req.UserID))
	if err != nil || collaboratorUserID == userID {
		return nil, ErrInvalidRequest
	}
	if _, err := s.repo.FindUserByID(context.Background(), collaboratorUserID); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrInvalidRequest
		}
		return nil, err
	}
	role := normalizeCollaboratorRole(req.Role)
	collaborator, err := s.repo.UpsertCollaborator(context.Background(), documentID, collaboratorUserID, role)
	if err != nil {
		return nil, err
	}
	return collaborator, nil
}

func (s *Service) RemoveCollaborator(userID, documentID, collaboratorUserID uuid.UUID) error {
	if _, err := s.findOwnedDocument(userID, documentID); err != nil {
		return err
	}
	return s.repo.DeleteCollaborator(context.Background(), documentID, collaboratorUserID)
}

func normalizeCollaboratorRole(value string) string {
	switch strings.TrimSpace(value) {
	case models.DocumentCollaboratorViewer:
		return models.DocumentCollaboratorViewer
	case models.DocumentCollaboratorCommenter:
		return models.DocumentCollaboratorCommenter
	case models.DocumentCollaboratorOwner:
		return models.DocumentCollaboratorOwner
	default:
		return models.DocumentCollaboratorEditor
	}
}
