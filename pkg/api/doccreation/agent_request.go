package doccreation

import (
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func (s *Service) prepareDocAgentRequest(userID, planID uuid.UUID) (*DocAgentRequest, error) {
	plan, err := s.findOwnedPlan(userID, planID)
	if err != nil {
		return nil, err
	}
	sourceProjectIDs, err := s.validateSourceProjectIDs(userID, storedStringArray(plan.SourceProjectIDs))
	if err != nil {
		return nil, err
	}
	diagramSetIDs, err := s.validateDiagramSetIDsWithDB(s.db, userID, diagramSetIDsFromPlanJSON(plan.PlanJSON))
	if err != nil {
		return nil, err
	}

	var doc *models.Document
	var currentRevision *models.DocumentRevision
	if plan.TargetDocumentID != nil {
		doc, err = s.findOwnedDocument(userID, *plan.TargetDocumentID)
		if err != nil {
			return nil, err
		}
		currentRevision, err = s.findCurrentRevision(doc)
		if err != nil {
			return nil, err
		}
	} else {
		doc = &models.Document{
			Title:    titleFromGoal(plan.Goal),
			Markdown: "",
			Content:  "{}",
		}
	}

	var template *templateVersionRecord
	if plan.DocumentTemplateVersionID != nil {
		template, err = s.findTemplateVersionWithDB(s.db, userID, *plan.DocumentTemplateVersionID)
		if err != nil {
			return nil, err
		}
	} else if doc != nil && doc.BoundTemplateVersionID != nil {
		template, err = s.findTemplateVersionWithDB(s.db, userID, *doc.BoundTemplateVersionID)
		if err != nil {
			return nil, err
		}
	}

	return &DocAgentRequest{
		UserID:           userID,
		Plan:             plan,
		Document:         doc,
		CurrentRevision:  currentRevision,
		OperationType:    operationTypeForIntent(plan.OperationIntent),
		SourceProjectIDs: sourceProjectIDs,
		Template:         template,
		DiagramSetIDs:    diagramSetIDs,
	}, nil
}
