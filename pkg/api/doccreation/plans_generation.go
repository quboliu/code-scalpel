package doccreation

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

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
		diagramSetIDs := diagramReferenceIDs(diagramRefs)
		diagramUsages := diagramUsagesForDiagramReferences(diagramRefs)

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

		operation := operationTypeForIntent(plan.OperationIntent)
		preview := renderProposalPreview(plan, doc, operation, template, diagramRefs)
		var sessionID *uuid.UUID
		generatedBy := "doc_creation_rule_based"
		if agentResult != nil && agentResult.SessionID != uuid.Nil {
			sid := agentResult.SessionID
			sessionID = &sid
			generatedBy = "doc_creation_agent"
			if agentPreview := strings.TrimSpace(agentResult.PreviewMarkdown); agentPreview != "" {
				if operation != models.DocumentProposalOpReplaceRange {
					agentPreview = stripDocAgentConversationalPreamble(agentPreview)
				}
				preview = agentPreview
			}
		}
		evidenceRefs := generationEvidenceRefs(sourceProjectIDs, template, diagramSetIDs)
		// replace_range：preview 是"选区替换片段"，跳过整文后处理（否则会把图表块/
		// 引用脚注塞进一句话的替换里，splice 后污染选区）（codex 复审 P1）。
		if operation != models.DocumentProposalOpReplaceRange {
			preview = ensureDiagramBlocksInMarkdown(preview, diagramRefs)
			preview = ensureCitationFootnotesInMarkdown(preview, evidenceRefs)
		}
		patch := map[string]any{
			"operation_type":     operation,
			"goal":               plan.Goal,
			"plan_id":            plan.ID.String(),
			"source_project_ids": sourceProjectIDs,
			"diagram_set_ids":    diagramSetIDs,
			"diagram_usages":     diagramUsages,
			"namespace_chain":    proposalNamespaceChain(diagramSetIDs),
			"generated_by":       generatedBy,
			"generated_at":       time.Now().UTC().Format(time.RFC3339),
		}
		if sessionID != nil {
			patch["agent_session_id"] = sessionID.String()
			patch["agent_skill_slug"] = docCreationAgentSkillSlug
		}
		if template != nil {
			patch["document_template_version_id"] = template.ID.String()
			patch["document_template_id"] = template.TemplateID.String()
			patch["document_template_slug"] = template.TemplateSlug
			patch["document_template_name"] = template.TemplateName
			patch["document_template_version_no"] = template.VersionNo
		}
		proposalStatus := models.DocumentProposalStatusPending
		markdownPatch, patchedPreview, patchErr := buildMarkdownPatchForProposal(plan, doc, operation, preview, template, diagramRefs)
		patch["markdown_patch"] = markdownPatch
		if patchErr != nil {
			if !errors.Is(patchErr, ErrProposalConflict) {
				return patchErr
			}
			proposalStatus = models.DocumentProposalStatusConflicted
			patch["patch_status"] = models.DocumentProposalStatusConflicted
			patch["conflict_reason"] = "target section not found"
		} else {
			preview = patchedPreview
			patch["patch_status"] = "ready"
		}
		patchJSON := mustMarshalMap(patch)

		var baseRevisionID *uuid.UUID
		if currentRevision != nil {
			baseRevisionID = &currentRevision.ID
		}
		proposal = models.DocumentChangeProposal{
			DocumentID:      doc.ID,
			BaseRevisionID:  baseRevisionID,
			SessionID:       sessionID,
			PlanID:          &plan.ID,
			Status:          proposalStatus,
			OperationType:   operation,
			PatchJSON:       patchJSON,
			PreviewMarkdown: preview,
			Summary:         proposalSummary(plan, operation),
			EvidenceRefs:    evidenceRefs,
			CreatedBy:       userID,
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
