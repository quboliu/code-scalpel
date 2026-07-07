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

func (s *Service) ListPresets(userID uuid.UUID) ([]models.DocCreationPreset, int64, error) {
	presets, err := s.repo.ListPresetsByUser(context.Background(), userID)
	if err != nil {
		return nil, 0, err
	}
	return presets, int64(len(presets)), nil
}

func (s *Service) CreatePreset(userID uuid.UUID, req CreatePresetRequest) (*models.DocCreationPreset, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, ErrInvalidRequest
	}
	count, err := s.repo.CountPresetsByName(context.Background(), userID, name)
	if err != nil {
		return nil, err
	}
	if count > 0 {
		return nil, ErrInvalidRequest
	}

	preset := models.DocCreationPreset{
		UserID:      userID,
		Name:        name,
		Description: strings.TrimSpace(req.Description),
		Tags:        mustMarshalStrings(cleanStringArray(req.Tags)),
	}
	if req.FromPlanID != nil && strings.TrimSpace(*req.FromPlanID) != "" {
		planID, err := uuid.Parse(strings.TrimSpace(*req.FromPlanID))
		if err != nil {
			return nil, ErrInvalidRequest
		}
		plan, err := s.findOwnedPlan(userID, planID)
		if err != nil {
			return nil, err
		}
		preset.Goal = plan.Goal
		preset.OutputLanguage = plan.OutputLanguage
		preset.SourceProjectIDs = plan.SourceProjectIDs
		preset.DocumentTemplateVersionID = plan.DocumentTemplateVersionID
		preset.ApplyMode = plan.ApplyMode
		preset.WebPolicy = plan.WebPolicy
		preset.OperationIntent = plan.OperationIntent
		preset.PlanJSON = plan.PlanJSON
	} else {
		goal := strings.TrimSpace(req.Goal)
		if goal == "" {
			return nil, ErrInvalidRequest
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
		preset.Goal = goal
		preset.OutputLanguage = normalizeOutputLanguage(req.OutputLanguage)
		preset.SourceProjectIDs = mustMarshalStrings(sourceProjectIDs)
		preset.DocumentTemplateVersionID = templateVersionID
		preset.ApplyMode = normalizeApplyMode(req.ApplyMode)
		preset.WebPolicy = normalizeWebPolicy(req.WebPolicy)
		preset.OperationIntent = normalizeOperationIntent(req.OperationIntent)
		preset.PlanJSON = planJSON
	}
	if err := s.repo.CreatePreset(context.Background(), &preset); err != nil {
		return nil, err
	}
	return &preset, nil
}

func (s *Service) UsePreset(userID, presetID uuid.UUID, req UsePresetRequest) (*models.DocCreationPreset, *models.DocCreationPlan, error) {
	preset, err := s.findOwnedPreset(userID, presetID)
	if err != nil {
		return nil, nil, err
	}
	plan, err := s.CreatePlan(userID, CreatePlanRequest{
		Goal:                      preset.Goal,
		TargetDocumentID:          req.TargetDocumentID,
		OutputLanguage:            preset.OutputLanguage,
		SourceProjectIDs:          storedStringArray(preset.SourceProjectIDs),
		DocumentTemplateVersionID: uuidString(preset.DocumentTemplateVersionID),
		ApplyMode:                 preset.ApplyMode,
		WebPolicy:                 preset.WebPolicy,
		OperationIntent:           preset.OperationIntent,
		PlanJSON:                  json.RawMessage(preset.PlanJSON),
	})
	if err != nil {
		return nil, nil, err
	}
	now := time.Now().UTC()
	if err := s.repo.UpdatePresetFields(context.Background(), preset.ID, map[string]any{"last_used_at": now}); err != nil {
		return nil, nil, err
	}
	preset.LastUsedAt = &now
	return preset, plan, nil
}

func (s *Service) DeletePreset(userID, presetID uuid.UUID) error {
	preset, err := s.findOwnedPreset(userID, presetID)
	if err != nil {
		return err
	}
	return s.repo.DeletePresetByID(context.Background(), preset.ID)
}

func (s *Service) findOwnedPreset(userID, presetID uuid.UUID) (*models.DocCreationPreset, error) {
	preset, err := s.repo.FindOwnedPreset(context.Background(), presetID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPresetNotFound
		}
		return nil, err
	}
	return preset, nil
}
