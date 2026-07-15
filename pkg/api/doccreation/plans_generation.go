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

	if s.docAgentRunner != nil {
		req, err := s.prepareDocAgentRequest(userID, planID)
		if err != nil {
			return nil, nil, nil, nil, err
		}
		agentResult, err = s.docAgentRunner.RunDocCreation(ctx, *req)
		if err != nil {
			return nil, nil, nil, nil, err
		}
	}

	err := s.repo.WithinTx(context.Background(), func(tx Repository) error {
		generated, err := s.generatePlanWithRepo(tx, generatePlanWithRepoInput{
			userID:      userID,
			planID:      planID,
			agentResult: agentResult,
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
	if result.createdDocument {
		s.enqueueParadigmExtractionBestEffort(result.doc.ID)
	}
	return result.plan, result.doc, result.currentRevision, &result.proposal, nil
}
