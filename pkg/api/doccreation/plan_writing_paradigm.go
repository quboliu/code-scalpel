package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func (s *Service) resolvePlanWritingParadigmWithDB(
	db *gorm.DB,
	userID uuid.UUID,
	plan *models.DocCreationPlan,
	doc *models.Document,
) (*templateVersionRecord, error) {
	if plan != nil && plan.DocumentTemplateVersionID != nil {
		return s.findTemplateVersionWithDB(db, userID, *plan.DocumentTemplateVersionID)
	}
	if doc != nil && doc.BoundTemplateVersionID != nil {
		return s.findTemplateVersionWithDB(db, userID, *doc.BoundTemplateVersionID)
	}
	return nil, nil
}
