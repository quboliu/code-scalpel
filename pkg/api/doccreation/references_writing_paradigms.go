package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

func (s *Service) validateTemplateVersion(userID, templateVersionID uuid.UUID) error {
	_, err := s.findTemplateVersionWithDB(s.db, userID, templateVersionID)
	return err
}

func (s *Service) findTemplateVersionWithDB(db *gorm.DB, userID, templateVersionID uuid.UUID) (*templateVersionRecord, error) {
	var record templateVersionRecord
	err := db.Table("document_template_versions v").
		Select(`v.id, v.template_id, t.slug AS template_slug, t.name AS template_name,
			v.version_no, v.body_markdown, v.schema_version, v.paradigm_json,
			v.variables_schema, v.diagram_slots,
			v.sample_context, v.status, v.created_at, v.updated_at`).
		Joins("JOIN document_templates t ON t.id = v.template_id").
		Where("v.id = ? AND v.status = ? AND t.status = ?", templateVersionID, models.DocumentTemplateStatusActive, models.DocumentTemplateStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "t", PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).PublishedPointerEquals("v.id").Gorm()).
		Scan(&record).Error
	if err != nil {
		return nil, err
	}
	if record.ID == uuid.Nil {
		return nil, ErrTemplateNotFound
	}
	return &record, nil
}
