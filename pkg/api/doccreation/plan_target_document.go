package doccreation

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type planTargetDocument struct {
	doc             *models.Document
	currentRevision *models.DocumentRevision
	createdDocument bool
}

func (s *Service) previewPlanTargetDocumentWithRepo(repo Repository, userID uuid.UUID, plan *models.DocCreationPlan) (planTargetDocument, error) {
	if plan == nil {
		return planTargetDocument{}, ErrInvalidRequest
	}
	if plan.TargetDocumentID == nil {
		return planTargetDocument{doc: transientPlanTargetDocument(plan)}, nil
	}

	return s.findPlanTargetDocumentWithRepo(repo, userID, *plan.TargetDocumentID)
}

func (s *Service) materializePlanTargetDocumentWithRepo(repo Repository, userID uuid.UUID, plan *models.DocCreationPlan) (planTargetDocument, error) {
	if plan == nil {
		return planTargetDocument{}, ErrInvalidRequest
	}
	if plan.TargetDocumentID == nil {
		doc, initialRevision, err := s.createDocumentWithRepo(repo, userID, CreateDocumentRequest{
			Title: titleFromGoal(plan.Goal),
		})
		if err != nil {
			return planTargetDocument{}, err
		}
		if err := markPlanTargetDocumentMaterializedWithRepo(repo, plan, doc.ID); err != nil {
			return planTargetDocument{}, err
		}
		return planTargetDocument{
			doc:             doc,
			currentRevision: initialRevision,
			createdDocument: true,
		}, nil
	}

	targetDocument, err := s.findPlanTargetDocumentWithRepo(repo, userID, *plan.TargetDocumentID)
	if err != nil {
		return planTargetDocument{}, err
	}
	if err := markPlanTargetDocumentMaterializedWithRepo(repo, plan, targetDocument.doc.ID); err != nil {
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

func (s *Service) findPlanTargetDocumentWithRepo(repo Repository, userID, documentID uuid.UUID) (planTargetDocument, error) {
	doc, err := s.findOwnedDocumentWithRepo(repo, userID, documentID)
	if err != nil {
		return planTargetDocument{}, err
	}
	currentRevision, err := s.findCurrentRevisionWithRepo(repo, doc)
	if err != nil {
		return planTargetDocument{}, err
	}
	return planTargetDocument{
		doc:             doc,
		currentRevision: currentRevision,
	}, nil
}

func markPlanTargetDocumentMaterializedWithRepo(repo Repository, plan *models.DocCreationPlan, documentID uuid.UUID) error {
	updates := map[string]any{
		"target_document_id": documentID,
		"status":             models.DocCreationPlanStatusExecuted,
	}
	if err := repo.UpdatePlanFields(context.Background(), plan.ID, updates); err != nil {
		return err
	}
	plan.TargetDocumentID = &documentID
	plan.Status = models.DocCreationPlanStatusExecuted
	return nil
}
