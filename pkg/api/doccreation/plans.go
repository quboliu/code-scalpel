package doccreation

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// CreatePlan stores an editable generation plan. It does not run the agent yet.
func (s *Service) CreatePlan(userID uuid.UUID, req CreatePlanRequest) (*models.DocCreationPlan, error) {
	composerCommand, err := s.applyComposerContextToPlanReq(userID, &req)
	if err != nil {
		return nil, err
	}

	goal := strings.TrimSpace(req.Goal)
	if goal == "" {
		return nil, ErrInvalidRequest
	}

	// / 命令（arm-the-turn）：载入领域命令 skill 的 prompt 拌进 goal。
	// freeform 引擎只把 goal 喂 LLM，故命令配方必须经 goal 注入。
	if composerCommand != nil {
		goal = buildGoalWithCommandPrompt(goal, composerCommand.Prompt)
	}

	targetDocumentID, err := parseOptionalUUID(req.TargetDocumentID)
	if err != nil {
		return nil, ErrInvalidRequest
	}
	if targetDocumentID != nil {
		if _, err := s.findOwnedDocument(userID, *targetDocumentID); err != nil {
			return nil, err
		}
	}

	sourceProjectIDs, err := s.validateSourceProjectIDs(userID, req.SourceProjectIDs)
	if err != nil {
		return nil, err
	}

	templateVersionID, err := parseOptionalUUID(req.DocumentTemplateVersionID)
	if err != nil {
		return nil, ErrInvalidRequest
	}
	if templateVersionID != nil {
		if err := s.validateTemplateVersion(userID, *templateVersionID); err != nil {
			return nil, err
		}
	}

	planJSON, err := normalizeJSON(req.PlanJSON, "{}")
	if err != nil {
		return nil, ErrInvalidRequest
	}
	if _, err := s.validateDiagramSetIDsWithDB(s.db, userID, diagramSetIDsFromPlanJSON(planJSON)); err != nil {
		return nil, err
	}
	planJSON, err = s.planJSONWithTemplateRecommendation(userID, goal, templateVersionID, planJSON)
	if err != nil {
		return nil, err
	}

	plan := models.DocCreationPlan{
		UserID:                    userID,
		TargetDocumentID:          targetDocumentID,
		Status:                    models.DocCreationPlanStatusDraft,
		Goal:                      goal,
		OutputLanguage:            normalizeOutputLanguage(req.OutputLanguage),
		SourceProjectIDs:          mustMarshalStrings(sourceProjectIDs),
		DocumentTemplateVersionID: templateVersionID,
		ApplyMode:                 normalizeApplyMode(req.ApplyMode),
		WebPolicy:                 normalizeWebPolicy(req.WebPolicy),
		OperationIntent:           normalizeOperationIntent(req.OperationIntent),
		PlanJSON:                  planJSON,
	}
	if err := s.db.Create(&plan).Error; err != nil {
		return nil, err
	}
	return &plan, nil
}

// GetPlan returns one owned plan.
func (s *Service) GetPlan(userID, planID uuid.UUID) (*models.DocCreationPlan, error) {
	return s.findOwnedPlan(userID, planID)
}

// UpdatePlan updates mutable plan fields before generation.
func (s *Service) UpdatePlan(userID, planID uuid.UUID, req UpdatePlanRequest) (*models.DocCreationPlan, error) {
	plan, err := s.findOwnedPlan(userID, planID)
	if err != nil {
		return nil, err
	}

	updates := map[string]any{}
	if req.Goal != nil {
		goal := strings.TrimSpace(*req.Goal)
		if goal == "" {
			return nil, ErrInvalidRequest
		}
		updates["goal"] = goal
	}
	if req.TargetDocumentID != nil {
		targetDocumentID, err := parseOptionalUUID(req.TargetDocumentID)
		if err != nil {
			return nil, ErrInvalidRequest
		}
		if targetDocumentID != nil {
			if _, err := s.findOwnedDocument(userID, *targetDocumentID); err != nil {
				return nil, err
			}
		}
		updates["target_document_id"] = targetDocumentID
	}
	if req.OutputLanguage != nil {
		updates["output_language"] = normalizeOutputLanguage(*req.OutputLanguage)
	}
	if req.SourceProjectIDs != nil {
		sourceProjectIDs, err := s.validateSourceProjectIDs(userID, *req.SourceProjectIDs)
		if err != nil {
			return nil, err
		}
		updates["source_project_ids"] = mustMarshalStrings(sourceProjectIDs)
	}
	if req.DocumentTemplateVersionID != nil {
		templateVersionID, err := parseOptionalUUID(req.DocumentTemplateVersionID)
		if err != nil {
			return nil, ErrInvalidRequest
		}
		if templateVersionID != nil {
			if err := s.validateTemplateVersion(userID, *templateVersionID); err != nil {
				return nil, err
			}
		}
		updates["document_template_version_id"] = templateVersionID
	}
	if req.ApplyMode != nil {
		updates["apply_mode"] = normalizeApplyMode(*req.ApplyMode)
	}
	if req.WebPolicy != nil {
		updates["web_policy"] = normalizeWebPolicy(*req.WebPolicy)
	}
	if req.OperationIntent != nil {
		updates["operation_intent"] = normalizeOperationIntent(*req.OperationIntent)
	}
	if req.PlanJSON != nil {
		planJSON, err := normalizeJSON(*req.PlanJSON, "{}")
		if err != nil {
			return nil, ErrInvalidRequest
		}
		if _, err := s.validateDiagramSetIDsWithDB(s.db, userID, diagramSetIDsFromPlanJSON(planJSON)); err != nil {
			return nil, err
		}
		updates["plan_json"] = planJSON
	}

	if len(updates) > 0 {
		if err := s.db.Model(plan).Updates(updates).Error; err != nil {
			return nil, err
		}
		if err := s.db.First(plan, "id = ?", plan.ID).Error; err != nil {
			return nil, err
		}
	}
	refreshedPlanJSON, err := s.planJSONWithTemplateRecommendation(userID, plan.Goal, plan.DocumentTemplateVersionID, plan.PlanJSON)
	if err != nil {
		return nil, err
	}
	if refreshedPlanJSON != plan.PlanJSON {
		if err := s.db.Model(plan).Update("plan_json", refreshedPlanJSON).Error; err != nil {
			return nil, err
		}
		plan.PlanJSON = refreshedPlanJSON
	}
	return plan, nil
}

func (s *Service) planJSONWithTemplateRecommendation(userID uuid.UUID, goal string, templateVersionID *uuid.UUID, raw string) (string, error) {
	payload := map[string]any{}
	if strings.TrimSpace(raw) != "" {
		if err := json.Unmarshal([]byte(raw), &payload); err != nil {
			return "", ErrInvalidRequest
		}
	}
	recommendation, err := s.templateRecommendation(userID, goal, templateVersionID)
	if err != nil {
		return "", err
	}
	if recommendation == nil {
		delete(payload, "template_recommendation")
	} else {
		payload["template_recommendation"] = recommendation
	}
	out, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	return string(out), nil
}

func (s *Service) templateRecommendation(userID uuid.UUID, goal string, templateVersionID *uuid.UUID) (map[string]any, error) {
	if templateVersionID != nil {
		template, err := s.findTemplateVersionWithDB(s.db, userID, *templateVersionID)
		if err != nil {
			return nil, err
		}
		return templateRecommendationPayload(*template, true, "用户已选择该模板；系统将按该模板约束文档结构。"), nil
	}
	templates, _, err := s.ListTemplates(userID, "")
	if err != nil {
		return nil, err
	}
	if len(templates) == 0 {
		return nil, nil
	}
	recommended := bestTemplateRecommendation(goal, templates)
	return templateRecommendationPayload(recommended, false, "未显式选择模板；系统建议先参考该模板，用户仍可保持无模板或改选。"), nil
}

func bestTemplateRecommendation(goal string, templates []templateVersionRecord) templateVersionRecord {
	if len(templates) == 0 {
		return templateVersionRecord{}
	}
	goal = strings.ToLower(goal)
	best := templates[0]
	bestScore := templateRecommendationScore(goal, best)
	for i := 1; i < len(templates); i++ {
		template := templates[i]
		score := templateRecommendationScore(goal, template)
		if score > bestScore {
			best = template
			bestScore = score
		}
	}
	return best
}

func templateRecommendationScore(goal string, template templateVersionRecord) int {
	score := 0
	for _, value := range []string{template.TemplateName, template.TemplateSlug} {
		value = strings.ToLower(strings.TrimSpace(value))
		if value != "" && strings.Contains(goal, value) {
			score += 10
		}
	}
	return score
}

func templateRecommendationPayload(template templateVersionRecord, selected bool, reason string) map[string]any {
	return map[string]any{
		"template_version_id": template.ID.String(),
		"template_id":         template.TemplateID.String(),
		"template_slug":       template.TemplateSlug,
		"template_name":       template.TemplateName,
		"version_no":          template.VersionNo,
		"selected":            selected,
		"reason":              reason,
		"source":              "doc_creation_template_recommender_v1",
	}
}

// ConfirmPlan marks the plan as user-approved for generation.
func (s *Service) ConfirmPlan(userID, planID uuid.UUID) (*models.DocCreationPlan, error) {
	plan, err := s.findOwnedPlan(userID, planID)
	if err != nil {
		return nil, err
	}
	if err := s.db.Model(plan).Update("status", models.DocCreationPlanStatusConfirmed).Error; err != nil {
		return nil, err
	}
	plan.Status = models.DocCreationPlanStatusConfirmed
	return plan, nil
}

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

func (s *Service) findOwnedPlan(userID, planID uuid.UUID) (*models.DocCreationPlan, error) {
	return s.findOwnedPlanWithDB(s.db, userID, planID)
}

func (s *Service) findOwnedPlanWithDB(db *gorm.DB, userID, planID uuid.UUID) (*models.DocCreationPlan, error) {
	var plan models.DocCreationPlan
	err := db.Where("id = ? AND user_id = ?", planID, userID).First(&plan).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPlanNotFound
		}
		return nil, err
	}
	return &plan, nil
}
