package doccreation

import (
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

func (s *Service) findVisibleParadigmTemplate(userID, templateID uuid.UUID) (*models.DocumentTemplate, error) {
	var template models.DocumentTemplate
	err := s.db.Where("id = ? AND status <> ?", templateID, models.DocumentTemplateStatusArchived).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).PublishedOnly().Gorm()).
		First(&template).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentTemplateNotFound
		}
		return nil, err
	}
	return &template, nil
}

func (s *Service) paradigmTemplateVersions(templateID uuid.UUID) ([]models.DocumentTemplateVersion, error) {
	var versions []models.DocumentTemplateVersion
	err := s.db.Where("template_id = ?", templateID).Order("version_no DESC").Find(&versions).Error
	return versions, err
}

func (s *Service) defaultParadigmVersion(template *models.DocumentTemplate) (*models.DocumentTemplateVersion, error) {
	var version models.DocumentTemplateVersion
	if template.DefaultVersionID != nil {
		err := s.db.First(&version, "id = ? AND template_id = ? AND status = ?", *template.DefaultVersionID, template.ID, models.DocumentTemplateStatusActive).Error
		if err == nil {
			return &version, nil
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, err
		}
	}

	err := s.db.Where("template_id = ? AND status = ?", template.ID, models.DocumentTemplateStatusActive).
		Order("version_no DESC").
		First(&version).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &version, nil
}

func documentTemplateOwnedBy(userID uuid.UUID, template *models.DocumentTemplate) bool {
	return template != nil && authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(template.OwnerID))
}

func (s *Service) publishedParadigmVersion(template *models.DocumentTemplate) (*models.DocumentTemplateVersion, error) {
	if template.PublishedVersionID == nil {
		return nil, ErrDocumentTemplatePublishMissing
	}
	var version models.DocumentTemplateVersion
	err := s.db.First(&version, "id = ? AND template_id = ? AND status = ?", *template.PublishedVersionID, template.ID, models.DocumentTemplateStatusActive).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentTemplatePublishMissing
		}
		return nil, err
	}
	return &version, nil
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
	var versionCount int64
	if err := s.db.Model(&models.DocumentTemplateVersion{}).
		Where("template_id = ? AND status = ?", template.ID, models.DocumentTemplateStatusActive).
		Count(&versionCount).Error; err != nil {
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
	var total int64
	err := s.db.Table("documents AS d").
		Joins("JOIN document_template_versions AS v ON v.id = d.bound_template_version_id").
		Where("v.template_id = ?", templateID).
		Scopes(assets.Scope("d").Own(userID).Gorm()).
		Count(&total).Error
	return total, err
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
