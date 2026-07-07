package doccreation

import (
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func (s *Service) resolvePlanWritingParadigmWithRepo(
	repo Repository,
	userID uuid.UUID,
	plan *models.DocCreationPlan,
	doc *models.Document,
) (*templateVersionRecord, error) {
	if plan != nil && plan.DocumentTemplateVersionID != nil {
		return s.findTemplateVersionWithRepo(repo, userID, *plan.DocumentTemplateVersionID)
	}
	if doc != nil && doc.BoundTemplateVersionID != nil {
		return s.findTemplateVersionWithRepo(repo, userID, *doc.BoundTemplateVersionID)
	}
	return nil, nil
}
