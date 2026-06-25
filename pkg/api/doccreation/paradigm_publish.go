package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

func (s *Service) PublishParadigm(userID, templateID uuid.UUID) (*ParadigmDetailResponse, error) {
	template, err := s.findMutableTemplate(s.db, userID, templateID)
	if err != nil {
		return nil, err
	}
	if err := s.db.Transaction(func(tx *gorm.DB) error {
		return assets.PublishPointer(tx, documentTemplatePublishConfig(), userID, template.ID)
	}); err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

func (s *Service) UnpublishParadigm(userID, templateID uuid.UUID) (*ParadigmDetailResponse, error) {
	template, err := s.findMutableTemplate(s.db, userID, templateID)
	if err != nil {
		return nil, err
	}
	if err := s.db.Transaction(func(tx *gorm.DB) error {
		return assets.UnpublishPointer(tx, documentTemplatePublishConfig(), userID, template.ID)
	}); err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

func documentTemplatePublishConfig() assets.PublishPointerConfig[models.DocumentTemplate] {
	return assets.PublishPointerConfig[models.DocumentTemplate]{
		Model:        &models.DocumentTemplate{},
		PublicValue:  models.DocumentTemplateVisibilityPublic,
		PrivateValue: models.DocumentTemplateVisibilityPrivate,
		NotFound:     ErrDocumentTemplateNotFound,
		AssetID: func(row *models.DocumentTemplate) uuid.UUID {
			return row.ID
		},
		OwnerID: func(row *models.DocumentTemplate) uuid.UUID {
			return row.OwnerID
		},
		Freeze: func(tx *gorm.DB, row *models.DocumentTemplate) (uuid.UUID, map[string]any, error) {
			if row.DefaultVersionID == nil {
				return uuid.Nil, nil, ErrDocumentTemplatePublishMissing
			}
			var count int64
			if err := tx.Model(&models.DocumentTemplateVersion{}).
				Where("id = ? AND template_id = ? AND status = ?", *row.DefaultVersionID, row.ID, models.DocumentTemplateStatusActive).
				Count(&count).Error; err != nil {
				return uuid.Nil, nil, err
			}
			if count == 0 {
				return uuid.Nil, nil, ErrDocumentTemplatePublishMissing
			}
			return *row.DefaultVersionID, nil, nil
		},
	}
}
