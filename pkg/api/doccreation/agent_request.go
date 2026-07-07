package doccreation

import (
	"github.com/google/uuid"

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
	requestContext, err := s.prepareDocAgentRequestContextWithRepo(s.repo, userID, planID)
	if err != nil {
		return nil, err
	}
	return docAgentRequestFromContext(userID, requestContext), nil
}

func (s *Service) prepareDocAgentRequestContextWithRepo(repo Repository, userID, planID uuid.UUID) (docAgentRequestContext, error) {
	plan, err := s.findOwnedPlanWithRepo(repo, userID, planID)
	if err != nil {
		return docAgentRequestContext{}, err
	}

	generationContext, err := s.preparePlanGenerationContextWithRepo(repo, userID, plan)
	if err != nil {
		return docAgentRequestContext{}, err
	}

	targetDocument, err := s.previewPlanTargetDocumentWithRepo(repo, userID, plan)
	if err != nil {
		return docAgentRequestContext{}, err
	}

	template, err := s.resolvePlanWritingParadigmWithRepo(repo, userID, plan, targetDocument.doc)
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
