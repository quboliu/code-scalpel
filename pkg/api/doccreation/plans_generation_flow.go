package doccreation

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

type generatePlanWithRepoInput struct {
	userID                   uuid.UUID
	planID                   uuid.UUID
	expectedPlan             planGenerationSnapshot
	agentResult              *DocAgentResult
	paradigmReferenceContext paradigmreference.Result
}

type planGenerationSnapshot struct {
	id                           uuid.UUID
	userID                       uuid.UUID
	targetDocumentID             uuid.UUID
	hasTargetDocument            bool
	status                       string
	goal                         string
	outputLanguage               string
	sourceProjectIDs             string
	documentTemplateVersionID    uuid.UUID
	hasDocumentTemplateVersionID bool
	applyMode                    string
	webPolicy                    string
	operationIntent              string
	planJSON                     string
}

func snapshotPlanForGeneration(plan *models.DocCreationPlan) planGenerationSnapshot {
	if plan == nil {
		return planGenerationSnapshot{}
	}
	snapshot := planGenerationSnapshot{
		id:               plan.ID,
		userID:           plan.UserID,
		status:           plan.Status,
		goal:             plan.Goal,
		outputLanguage:   plan.OutputLanguage,
		sourceProjectIDs: plan.SourceProjectIDs,
		applyMode:        plan.ApplyMode,
		webPolicy:        plan.WebPolicy,
		operationIntent:  plan.OperationIntent,
		planJSON:         plan.PlanJSON,
	}
	if plan.TargetDocumentID != nil {
		snapshot.targetDocumentID = *plan.TargetDocumentID
		snapshot.hasTargetDocument = true
	}
	if plan.DocumentTemplateVersionID != nil {
		snapshot.documentTemplateVersionID = *plan.DocumentTemplateVersionID
		snapshot.hasDocumentTemplateVersionID = true
	}
	return snapshot
}

type generatePlanWithRepoResult struct {
	plan            *models.DocCreationPlan
	doc             *models.Document
	currentRevision *models.DocumentRevision
	proposal        models.DocumentChangeProposal
	createdDocument bool
}

func (s *Service) generatePlanWithRepo(repo Repository, input generatePlanWithRepoInput) (generatePlanWithRepoResult, error) {
	plan, err := s.findOwnedPlanForUpdateWithRepo(repo, input.userID, input.planID)
	if err != nil {
		return generatePlanWithRepoResult{}, err
	}
	if snapshotPlanForGeneration(plan) != input.expectedPlan {
		return generatePlanWithRepoResult{}, ErrPlanChangedDuringGeneration
	}

	draft, err := s.preparePlanProposalDraftWithRepo(repo, input.userID, plan, input.agentResult, input.paradigmReferenceContext)
	if err != nil {
		return generatePlanWithRepoResult{}, err
	}

	execution, err := s.executeGeneratedProposalWithRepo(repo, generatedProposalExecutionInput{
		userID: input.userID,
		draft:  draft,
	})
	if err != nil {
		return generatePlanWithRepoResult{}, err
	}
	return generatePlanWithRepoResult{
		plan:            draft.plan,
		doc:             execution.doc,
		currentRevision: execution.currentRevision,
		proposal:        execution.proposal,
		createdDocument: draft.createdDocument,
	}, nil
}

func (s *Service) findOwnedPlanForUpdateWithRepo(repo Repository, userID, planID uuid.UUID) (*models.DocCreationPlan, error) {
	plan, err := repo.FindOwnedPlanForUpdate(context.Background(), planID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPlanNotFound
		}
		return nil, err
	}
	return plan, nil
}
