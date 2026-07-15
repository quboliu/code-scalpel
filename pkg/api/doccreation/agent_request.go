package doccreation

import (
	"fmt"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

type docAgentRequestContext struct {
	plan                     *models.DocCreationPlan
	doc                      *models.Document
	currentRevision          *models.DocumentRevision
	sourceProjectIDs         []string
	diagramSetIDs            []string
	template                 *templateVersionRecord
	paradigmReferenceContext paradigmreference.Result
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

	// fail-closed：replace_range 没有可用文本锚就不许盲跑——盲跑的结局是模型
	// 收不到选区、只能输出求助文案，而那段文案会被存成正式 proposal（接受即
	// 覆盖全文，ST 用例 B-MD-1 的真实事故）。
	if plan.OperationIntent == "replace_range" && parsePlanSelectionAnchor(plan.PlanJSON) == nil {
		return docAgentRequestContext{}, fmt.Errorf(
			"replace_range 计划缺少选区锚点（plan_json.selection_anchor.selected_text）: %w", ErrInvalidRequest)
	}

	generationContext, err := s.preparePlanGenerationContextWithRepo(repo, userID, plan, nil)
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
		plan:                     plan,
		doc:                      targetDocument.doc,
		currentRevision:          targetDocument.currentRevision,
		sourceProjectIDs:         generationContext.sourceProjectIDs,
		diagramSetIDs:            diagramReferenceIDs(generationContext.diagramRefs),
		template:                 template,
		paradigmReferenceContext: generationContext.paradigmReferences,
	}, nil
}

func docAgentRequestFromContext(userID uuid.UUID, requestContext docAgentRequestContext) *DocAgentRequest {
	return &DocAgentRequest{
		UserID:                   userID,
		Plan:                     requestContext.plan,
		Document:                 requestContext.doc,
		CurrentRevision:          requestContext.currentRevision,
		OperationType:            operationTypeForIntent(requestContext.plan.OperationIntent),
		SourceProjectIDs:         requestContext.sourceProjectIDs,
		Template:                 requestContext.template,
		DiagramSetIDs:            requestContext.diagramSetIDs,
		ParadigmReferenceContext: requestContext.paradigmReferenceContext,
	}
}
