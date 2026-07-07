package doccreation

import (
	"context"

	"github.com/google/uuid"
)

func (s *Service) PublishParadigm(userID, templateID uuid.UUID) (*ParadigmDetailResponse, error) {
	template, err := s.findMutableTemplateWithRepo(s.repo, userID, templateID)
	if err != nil {
		return nil, err
	}
	if err := s.repo.PublishTemplate(context.Background(), userID, template.ID); err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

func (s *Service) UnpublishParadigm(userID, templateID uuid.UUID) (*ParadigmDetailResponse, error) {
	template, err := s.findMutableTemplateWithRepo(s.repo, userID, templateID)
	if err != nil {
		return nil, err
	}
	if err := s.repo.UnpublishTemplate(context.Background(), userID, template.ID); err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}
