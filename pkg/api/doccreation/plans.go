package doccreation

import (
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
