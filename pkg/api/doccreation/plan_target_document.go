package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type planTargetDocument struct {
	doc             *models.Document
	currentRevision *models.DocumentRevision
}

func (s *Service) previewPlanTargetDocumentWithDB(db *gorm.DB, userID uuid.UUID, plan *models.DocCreationPlan) (planTargetDocument, error) {
	if plan == nil {
		return planTargetDocument{}, ErrInvalidRequest
	}
	if plan.TargetDocumentID == nil {
		return planTargetDocument{doc: transientPlanTargetDocument(plan)}, nil
	}

	return s.findPlanTargetDocumentWithDB(db, userID, *plan.TargetDocumentID)
}

func (s *Service) materializePlanTargetDocumentWithDB(tx *gorm.DB, userID uuid.UUID, plan *models.DocCreationPlan) (planTargetDocument, error) {
	if plan == nil {
		return planTargetDocument{}, ErrInvalidRequest
	}
	if plan.TargetDocumentID == nil {
		doc, initialRevision, err := s.createDocumentInTx(tx, userID, CreateDocumentRequest{
			Title: titleFromGoal(plan.Goal),
		})
		if err != nil {
			return planTargetDocument{}, err
		}
		if err := markPlanTargetDocumentMaterializedWithDB(tx, plan, doc.ID); err != nil {
			return planTargetDocument{}, err
		}
		return planTargetDocument{
			doc:             doc,
			currentRevision: initialRevision,
		}, nil
	}

	targetDocument, err := s.findPlanTargetDocumentWithDB(tx, userID, *plan.TargetDocumentID)
	if err != nil {
		return planTargetDocument{}, err
	}
	if err := markPlanTargetDocumentMaterializedWithDB(tx, plan, targetDocument.doc.ID); err != nil {
		return planTargetDocument{}, err
	}
	return targetDocument, nil
}

func transientPlanTargetDocument(plan *models.DocCreationPlan) *models.Document {
	return &models.Document{
		Title:    titleFromGoal(plan.Goal),
		Markdown: "",
		Content:  "{}",
	}
}

func (s *Service) findPlanTargetDocumentWithDB(db *gorm.DB, userID, documentID uuid.UUID) (planTargetDocument, error) {
	doc, err := s.findOwnedDocumentWithDB(db, userID, documentID)
	if err != nil {
		return planTargetDocument{}, err
	}
	currentRevision, err := s.findCurrentRevisionWithDB(db, doc)
	if err != nil {
		return planTargetDocument{}, err
	}
	return planTargetDocument{
		doc:             doc,
		currentRevision: currentRevision,
	}, nil
}

func markPlanTargetDocumentMaterializedWithDB(tx *gorm.DB, plan *models.DocCreationPlan, documentID uuid.UUID) error {
	if err := tx.Model(plan).Updates(map[string]any{
		"target_document_id": documentID,
		"status":             models.DocCreationPlanStatusExecuted,
	}).Error; err != nil {
		return err
	}
	plan.TargetDocumentID = &documentID
	plan.Status = models.DocCreationPlanStatusExecuted
	return nil
}
