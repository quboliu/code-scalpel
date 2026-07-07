package doccreation

import (
	"context"

	"github.com/google/uuid"
)

func (s *Service) validateTemplateVersion(userID, templateVersionID uuid.UUID) error {
	_, err := s.findTemplateVersionWithRepo(s.repo, userID, templateVersionID)
	return err
}

func (s *Service) findTemplateVersionWithRepo(repo Repository, userID, templateVersionID uuid.UUID) (*templateVersionRecord, error) {
	record, err := repo.FindTemplateVersionRecord(context.Background(), templateVersionID, userID)
	if err != nil {
		return nil, err
	}
	if record.ID == uuid.Nil {
		return nil, ErrTemplateNotFound
	}
	return record, nil
}
