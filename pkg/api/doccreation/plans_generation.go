package doccreation

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// GeneratePlan creates a proposal from a confirmed plan. When a real Doc Agent
// runner is configured, the proposal preview comes from the agent session
// result and is linked via session_id. Without a runner, the rule-based
// fallback remains explicit and session-less for local smoke environments.
func (s *Service) GeneratePlan(ctx context.Context, userID, planID uuid.UUID) (*models.DocCreationPlan, *models.Document, *models.DocumentRevision, *models.DocumentChangeProposal, error) {
	var agentResult *DocAgentResult
	var result generatePlanWithRepoResult
	request, err := s.prepareDocAgentRequest(userID, planID)
	if err != nil {
		return nil, nil, nil, nil, err
	}
	expectedPlan := snapshotPlanForGeneration(request.Plan)

	if s.docAgentRunner != nil {
		agentResult, err = s.docAgentRunner.RunDocCreation(ctx, *request)
		if err != nil {
			return nil, nil, nil, nil, err
		}
		if agentResult != nil {
			agentResult.ParadigmReferenceContext = request.ParadigmReferenceContext
		}
	}

	err = s.repo.WithinTx(context.Background(), func(tx Repository) error {
		generated, err := s.generatePlanWithRepo(tx, generatePlanWithRepoInput{
			userID:                   userID,
			planID:                   planID,
			expectedPlan:             expectedPlan,
			agentResult:              agentResult,
			paradigmReferenceContext: request.ParadigmReferenceContext,
		})
		if err != nil {
			return err
		}
		result = generated
		return nil
	})
	if err != nil {
		return nil, nil, nil, nil, err
	}
	if result.createdDocument || result.proposal.Status == models.DocumentProposalStatusApplied {
		s.enqueueParadigmExtractionBestEffort(result.doc.ID, result.doc.Markdown, result.doc.Content)
	}
	return result.plan, result.doc, result.currentRevision, &result.proposal, nil
}
