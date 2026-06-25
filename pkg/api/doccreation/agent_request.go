package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type docAgentRequestContext struct {
	plan             *models.DocCreationPlan
	doc              *models.Document
	currentRevision  *models.DocumentRevision
	sourceProjectIDs []string
	diagramSetIDs    []string
	template         *templateVersionRecord
}

func (s *Service) prepareDocAgentRequest(userID, planID uuid.UUID) (*DocAgentRequest, error) {
	requestContext, err := s.prepareDocAgentRequestContextWithDB(s.db, userID, planID)
	if err != nil {
		return nil, err
	}
	return docAgentRequestFromContext(userID, requestContext), nil
}

func (s *Service) prepareDocAgentRequestContextWithDB(db *gorm.DB, userID, planID uuid.UUID) (docAgentRequestContext, error) {
	plan, err := s.findOwnedPlanWithDB(db, userID, planID)
	if err != nil {
		return docAgentRequestContext{}, err
	}

	generationContext, err := s.preparePlanGenerationContextWithDB(db, userID, plan)
	if err != nil {
		return docAgentRequestContext{}, err
	}

	targetDocument, err := s.previewPlanTargetDocumentWithDB(db, userID, plan)
	if err != nil {
		return docAgentRequestContext{}, err
	}

	template, err := s.resolvePlanWritingParadigmWithDB(db, userID, plan, targetDocument.doc)
	if err != nil {
		return docAgentRequestContext{}, err
	}

	return docAgentRequestContext{
		plan:             plan,
		doc:              targetDocument.doc,
		currentRevision:  targetDocument.currentRevision,
		sourceProjectIDs: generationContext.sourceProjectIDs,
		diagramSetIDs:    diagramReferenceIDs(generationContext.diagramRefs),
		template:         template,
	}, nil
}

func docAgentRequestFromContext(userID uuid.UUID, requestContext docAgentRequestContext) *DocAgentRequest {
	return &DocAgentRequest{
		UserID:           userID,
		Plan:             requestContext.plan,
		Document:         requestContext.doc,
		CurrentRevision:  requestContext.currentRevision,
		OperationType:    operationTypeForIntent(requestContext.plan.OperationIntent),
		SourceProjectIDs: requestContext.sourceProjectIDs,
		Template:         requestContext.template,
		DiagramSetIDs:    requestContext.diagramSetIDs,
	}
}
