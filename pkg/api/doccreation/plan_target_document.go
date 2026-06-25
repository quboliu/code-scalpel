package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func (s *Service) preparePlanTargetDocumentWithDB(tx *gorm.DB, userID uuid.UUID, plan *models.DocCreationPlan) (*models.Document, *models.DocumentRevision, error) {
	if plan.TargetDocumentID == nil {
		doc, initialRevision, err := s.createDocumentInTx(tx, userID, CreateDocumentRequest{
			Title: titleFromGoal(plan.Goal),
		})
		if err != nil {
			return nil, nil, err
		}
		if err := tx.Model(plan).Updates(map[string]any{
			"target_document_id": doc.ID,
			"status":             models.DocCreationPlanStatusExecuted,
		}).Error; err != nil {
			return nil, nil, err
		}
		plan.TargetDocumentID = &doc.ID
		plan.Status = models.DocCreationPlanStatusExecuted
		return doc, initialRevision, nil
	}

	doc, err := s.findOwnedDocumentWithDB(tx, userID, *plan.TargetDocumentID)
	if err != nil {
		return nil, nil, err
	}
	currentRevision, err := s.findCurrentRevisionWithDB(tx, doc)
	if err != nil {
		return nil, nil, err
	}
	if err := tx.Model(plan).Update("status", models.DocCreationPlanStatusExecuted).Error; err != nil {
		return nil, nil, err
	}
	plan.Status = models.DocCreationPlanStatusExecuted
	return doc, currentRevision, nil
}
