package doccreation

import (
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
	var collaborators []models.DocumentCollaborator
	if err := s.db.Where("document_id = ?", documentID).Order("created_at ASC").Find(&collaborators).Error; err != nil {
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
	var user models.User
	if err := s.db.First(&user, "id = ?", collaboratorUserID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrInvalidRequest
		}
		return nil, err
	}
	role := normalizeCollaboratorRole(req.Role)
	collaborator := models.DocumentCollaborator{
		DocumentID: documentID,
		UserID:     collaboratorUserID,
		Role:       role,
	}
	err = s.db.Where("document_id = ? AND user_id = ?", documentID, collaboratorUserID).
		Assign(models.DocumentCollaborator{Role: role}).
		FirstOrCreate(&collaborator).Error
	if err != nil {
		return nil, err
	}
	return &collaborator, nil
}

func (s *Service) RemoveCollaborator(userID, documentID, collaboratorUserID uuid.UUID) error {
	if _, err := s.findOwnedDocument(userID, documentID); err != nil {
		return err
	}
	return s.db.Where("document_id = ? AND user_id = ?", documentID, collaboratorUserID).Delete(&models.DocumentCollaborator{}).Error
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
