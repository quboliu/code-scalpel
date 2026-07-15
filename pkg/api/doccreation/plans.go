package doccreation

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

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
	if _, err := s.validateDiagramSetIDsWithRepo(s.repo, userID, diagramSetIDsFromPlanJSON(planJSON)); err != nil {
		return nil, err
	}
	planJSON, err = s.planJSONWithTemplateRecommendation(userID, goal, templateVersionID, planJSON)
	if err != nil {
		return nil, err
	}
	planJSON, err = planJSONWithSelectionAnchor(planJSON, req.SelectionAnchor)
	if err != nil {
		return nil, ErrInvalidRequest
	}
	storedReferences, referencesPresent, err := paradigmReferencesFromPlanJSON(planJSON)
	if err != nil {
		return nil, ErrInvalidRequest
	}
	if req.ParadigmReferences != nil {
		storedReferences = req.ParadigmReferences
		referencesPresent = true
		planJSON, err = planJSONReplacingParadigmReferences(planJSON, storedReferences, true)
		if err != nil {
			return nil, ErrInvalidRequest
		}
	}
	if referencesPresent {
		if _, err := s.resolveParadigmReferences(context.Background(), userID, storedReferences); err != nil {
			return nil, err
		}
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
	if err := s.repo.CreatePlan(context.Background(), &plan); err != nil {
		return nil, err
	}
	return &plan, nil
}

// planJSONWithSelectionAnchor merges the top-level selection_anchor request
// field into plan_json.selection_anchor — the single location every consumer
// (agent_input / markdown_patch) reads from. The frontend has always sent the
// anchor top-level; before this merge existed it was silently dropped by
// binding and replace_range ran blind (ST 用例 B-MD-1).
func planJSONWithSelectionAnchor(planJSON string, anchor json.RawMessage) (string, error) {
	trimmed := strings.TrimSpace(string(anchor))
	if trimmed == "" || trimmed == "null" {
		return planJSON, nil
	}
	var anchorObj map[string]json.RawMessage
	if err := json.Unmarshal(anchor, &anchorObj); err != nil {
		return "", err
	}
	var plan map[string]json.RawMessage
	if err := json.Unmarshal([]byte(planJSON), &plan); err != nil {
		return "", err
	}
	if plan == nil {
		plan = map[string]json.RawMessage{}
	}
	encodedAnchor, err := json.Marshal(anchorObj)
	if err != nil {
		return "", err
	}
	plan["selection_anchor"] = encodedAnchor
	merged, err := json.Marshal(plan)
	if err != nil {
		return "", err
	}
	return string(merged), nil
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
	existingReferences, existingReferencesPresent, err := paradigmReferencesFromPlanJSON(plan.PlanJSON)
	if err != nil {
		return nil, ErrInvalidRequest
	}
	if req.PlanJSON != nil || req.ParadigmReferences != nil {
		planJSON := plan.PlanJSON
		if req.PlanJSON != nil {
			planJSON, err = normalizeJSON(*req.PlanJSON, "{}")
			if err != nil {
				return nil, ErrInvalidRequest
			}
		}
		finalReferences := existingReferences
		finalReferencesPresent := existingReferencesPresent
		if req.ParadigmReferences != nil {
			finalReferences = *req.ParadigmReferences
			finalReferencesPresent = true
		}
		planJSON, err = planJSONReplacingParadigmReferences(planJSON, finalReferences, finalReferencesPresent)
		if err != nil {
			return nil, ErrInvalidRequest
		}
		if finalReferencesPresent {
			if _, err := s.resolveParadigmReferences(context.Background(), userID, finalReferences); err != nil {
				return nil, err
			}
		}
		if _, err := s.validateDiagramSetIDsWithRepo(s.repo, userID, diagramSetIDsFromPlanJSON(planJSON)); err != nil {
			return nil, err
		}
		updates["plan_json"] = planJSON
	}

	if len(updates) > 0 {
		if err := s.repo.UpdatePlanFields(context.Background(), plan.ID, updates); err != nil {
			return nil, err
		}
		reloaded, err := s.repo.FindPlanByID(context.Background(), plan.ID)
		if err != nil {
			return nil, err
		}
		*plan = *reloaded
	}
	refreshedPlanJSON, err := s.planJSONWithTemplateRecommendation(userID, plan.Goal, plan.DocumentTemplateVersionID, plan.PlanJSON)
	if err != nil {
		return nil, err
	}
	if refreshedPlanJSON != plan.PlanJSON {
		if err := s.repo.UpdatePlanFields(context.Background(), plan.ID, map[string]any{"plan_json": refreshedPlanJSON}); err != nil {
			return nil, err
		}
		plan.PlanJSON = refreshedPlanJSON
	}
	return plan, nil
}

// ConfirmPlan marks the plan as user-approved for generation.
func (s *Service) ConfirmPlan(userID, planID uuid.UUID) (*models.DocCreationPlan, error) {
	plan, err := s.findOwnedPlan(userID, planID)
	if err != nil {
		return nil, err
	}
	if err := s.repo.UpdatePlanFields(context.Background(), plan.ID, map[string]any{"status": models.DocCreationPlanStatusConfirmed}); err != nil {
		return nil, err
	}
	plan.Status = models.DocCreationPlanStatusConfirmed
	return plan, nil
}

func (s *Service) findOwnedPlan(userID, planID uuid.UUID) (*models.DocCreationPlan, error) {
	return s.findOwnedPlanWithRepo(s.repo, userID, planID)
}

func (s *Service) findOwnedPlanWithRepo(repo Repository, userID, planID uuid.UUID) (*models.DocCreationPlan, error) {
	plan, err := repo.FindOwnedPlan(context.Background(), planID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPlanNotFound
		}
		return nil, err
	}
	return plan, nil
}
