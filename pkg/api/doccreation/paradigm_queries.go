package doccreation

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

func (s *Service) findVisibleParadigmTemplate(userID, templateID uuid.UUID) (*models.DocumentTemplate, error) {
	template, err := s.repo.FindVisibleTemplate(context.Background(), templateID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentTemplateNotFound
		}
		return nil, err
	}
	return template, nil
}

func (s *Service) paradigmTemplateVersions(templateID uuid.UUID) ([]models.DocumentTemplateVersion, error) {
	return s.repo.ListTemplateVersionsByTemplate(context.Background(), templateID)
}

func (s *Service) defaultParadigmVersion(template *models.DocumentTemplate) (*models.DocumentTemplateVersion, error) {
	if template.DefaultVersionID != nil {
		version, err := s.repo.FindActiveTemplateVersionByID(context.Background(), *template.DefaultVersionID, template.ID)
		if err == nil {
			return version, nil
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, err
		}
	}

	version, err := s.repo.FindLatestActiveTemplateVersion(context.Background(), template.ID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return version, nil
}

func documentTemplateOwnedBy(userID uuid.UUID, template *models.DocumentTemplate) bool {
	return template != nil && authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(template.OwnerID))
}

func (s *Service) publishedParadigmVersion(template *models.DocumentTemplate) (*models.DocumentTemplateVersion, error) {
	if template.PublishedVersionID == nil {
		return nil, ErrDocumentTemplatePublishMissing
	}
	version, err := s.repo.FindActiveTemplateVersionByID(context.Background(), *template.PublishedVersionID, template.ID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentTemplatePublishMissing
		}
		return nil, err
	}
	return version, nil
}

func (s *Service) visibleParadigmTemplateVersions(userID uuid.UUID, template *models.DocumentTemplate) ([]models.DocumentTemplateVersion, error) {
	if documentTemplateOwnedBy(userID, template) {
		return s.paradigmTemplateVersions(template.ID)
	}
	version, err := s.publishedParadigmVersion(template)
	if err != nil {
		return nil, err
	}
	return []models.DocumentTemplateVersion{*version}, nil
}

func (s *Service) paradigmListVersion(userID uuid.UUID, template *models.DocumentTemplate) (*models.DocumentTemplateVersion, error) {
	if documentTemplateOwnedBy(userID, template) {
		return s.defaultParadigmVersion(template)
	}
	return s.publishedParadigmVersion(template)
}

func (s *Service) toParadigmListItem(userID uuid.UUID, template *models.DocumentTemplate) (ParadigmListItemResponse, error) {
	versionCount, err := s.repo.CountActiveTemplateVersionsByTemplate(context.Background(), template.ID)
	if err != nil {
		return ParadigmListItemResponse{}, err
	}

	boundCount, err := s.countBoundParadigmDocuments(userID, template.ID)
	if err != nil {
		return ParadigmListItemResponse{}, err
	}

	defaultVersion, err := s.paradigmListVersion(userID, template)
	if err != nil {
		return ParadigmListItemResponse{}, err
	}
	var defaultVersionResponse *ParadigmVersionResponse
	if defaultVersion != nil {
		response, err := toParadigmVersionResponse(defaultVersion)
		if err != nil {
			return ParadigmListItemResponse{}, err
		}
		defaultVersionResponse = &response
	}

	return ParadigmListItemResponse{
		ID:                  template.ID.String(),
		Slug:                template.Slug,
		Name:                template.Name,
		Description:         template.Description,
		Category:            template.Category,
		Visibility:          template.Visibility,
		OwnerID:             uuidString(&template.OwnerID),
		DefaultVersionID:    uuidString(template.DefaultVersionID),
		PublishedVersionID:  uuidString(template.PublishedVersionID),
		Status:              template.Status,
		DefaultVersion:      defaultVersionResponse,
		VersionsCount:       versionCount,
		BoundDocumentsCount: boundCount,
		CreatedAt:           formatTime(template.CreatedAt),
		UpdatedAt:           formatTime(template.UpdatedAt),
	}, nil
}

func (s *Service) countBoundParadigmDocuments(userID, templateID uuid.UUID) (int64, error) {
	return s.repo.CountBoundParadigmDocuments(context.Background(), templateID, userID)
}

func toParadigmVersionResponse(version *models.DocumentTemplateVersion) (ParadigmVersionResponse, error) {
	normalized, err := paradigm.Normalize(version.SchemaVersion, version.ParadigmJSON, version.BodyMarkdown)
	if err != nil {
		return ParadigmVersionResponse{}, err
	}
	return ParadigmVersionResponse{
		ID:            version.ID.String(),
		TemplateID:    version.TemplateID.String(),
		VersionNo:     version.VersionNo,
		BodyMarkdown:  version.BodyMarkdown,
		SchemaVersion: version.SchemaVersion,
		Paradigm:      normalized,
		Status:        version.Status,
		CreatedBy:     uuidString(version.CreatedBy),
		CreatedAt:     formatTime(version.CreatedAt),
		UpdatedAt:     formatTime(version.UpdatedAt),
	}, nil
}
