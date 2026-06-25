package doccreation

import (
	"context"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// GeneratePlan creates a proposal from a confirmed plan. When a real Doc Agent
// runner is configured, the proposal preview comes from the agent session
// result and is linked via session_id. Without a runner, the rule-based
// fallback remains explicit and session-less for local smoke environments.
func (s *Service) GeneratePlan(ctx context.Context, userID, planID uuid.UUID) (*models.DocCreationPlan, *models.Document, *models.DocumentRevision, *models.DocumentChangeProposal, error) {
	var plan *models.DocCreationPlan
	var doc *models.Document
	var currentRevision *models.DocumentRevision
	var proposal models.DocumentChangeProposal
	var appliedRevision *models.DocumentRevision
	var agentResult *DocAgentResult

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

	err := s.db.Transaction(func(tx *gorm.DB) error {
		foundPlan, err := s.findOwnedPlanWithDB(tx, userID, planID)
		if err != nil {
			return err
		}
		plan = foundPlan

		sourceProjectIDs, err := s.validateSourceProjectIDsWithDB(tx, userID, storedStringArray(plan.SourceProjectIDs))
		if err != nil {
			return err
		}
		plan.SourceProjectIDs = mustMarshalStrings(sourceProjectIDs)

		var template *templateVersionRecord
		if plan.DocumentTemplateVersionID != nil {
			template, err = s.findTemplateVersionWithDB(tx, userID, *plan.DocumentTemplateVersionID)
			if err != nil {
				return err
			}
		}

		diagramRefs, err := s.findDiagramReferencesWithDB(tx, userID, diagramSetIDsFromPlanJSON(plan.PlanJSON))
		if err != nil {
			return err
		}

		if plan.TargetDocumentID == nil {
			created, initialRevision, err := s.createDocumentInTx(tx, userID, CreateDocumentRequest{
				Title: titleFromGoal(plan.Goal),
			})
			if err != nil {
				return err
			}
			doc = created
			currentRevision = initialRevision
			if err := tx.Model(plan).Updates(map[string]any{
				"target_document_id": doc.ID,
				"status":             models.DocCreationPlanStatusExecuted,
			}).Error; err != nil {
				return err
			}
			plan.TargetDocumentID = &doc.ID
			plan.Status = models.DocCreationPlanStatusExecuted
		} else {
			doc, err = s.findOwnedDocumentWithDB(tx, userID, *plan.TargetDocumentID)
			if err != nil {
				return err
			}
			currentRevision, err = s.findCurrentRevisionWithDB(tx, doc)
			if err != nil {
				return err
			}
			if err := tx.Model(plan).Update("status", models.DocCreationPlanStatusExecuted).Error; err != nil {
				return err
			}
			plan.Status = models.DocCreationPlanStatusExecuted
		}

		proposal, err = buildDocumentChangeProposal(proposalBuildInput{
			userID:           userID,
			plan:             plan,
			doc:              doc,
			currentRevision:  currentRevision,
			template:         template,
			sourceProjectIDs: sourceProjectIDs,
			diagramRefs:      diagramRefs,
			agentResult:      agentResult,
		})
		if err != nil {
			return err
		}
		if err := tx.Create(&proposal).Error; err != nil {
			return err
		}
		if err := s.persistTraceGraphForProposalWithDB(tx, userID, &proposal); err != nil {
			return err
		}

		if plan.ApplyMode == models.DocumentApplyModeAuto {
			appliedProposal, applied, appliedDoc, err := s.applyPendingProposalWithTx(
				tx,
				userID,
				proposal.ID,
				models.DocumentApplyModeAuto,
				models.DocumentRevisionChangeAgentAutoApply,
			)
			if err != nil {
				return err
			}
			proposal = *appliedProposal
			doc = appliedDoc
			appliedRevision = applied
		}

		return nil
	})
	if err != nil {
		return nil, nil, nil, nil, err
	}
	if appliedRevision != nil {
		currentRevision = appliedRevision
	}
	return plan, doc, currentRevision, &proposal, nil
}
