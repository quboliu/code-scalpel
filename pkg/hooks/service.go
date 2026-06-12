package hooks

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

var ErrNotFound = errors.New("hook not found")

type Service struct {
	db *gorm.DB
}

func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

type CreateInput struct {
	EventType string            `json:"event_type"`
	Filter    json.RawMessage   `json:"filter"`
	Target    models.HookTarget `json:"target"`
	TargetID  uuid.UUID         `json:"target_id"`
	Enabled   *bool             `json:"enabled"`
}

type UpdateInput struct {
	EventType *string            `json:"event_type"`
	Filter    *json.RawMessage   `json:"filter"`
	Target    *models.HookTarget `json:"target"`
	TargetID  *uuid.UUID         `json:"target_id"`
	Enabled   *bool              `json:"enabled"`
}

func (s *Service) Create(ctx context.Context, ownerID uuid.UUID, in CreateInput) (*models.Hook, error) {
	eventType := strings.TrimSpace(in.EventType)
	if eventType == "" {
		return nil, errors.New("event_type is required")
	}
	if err := validateTarget(in.Target, in.TargetID); err != nil {
		return nil, err
	}
	filter, err := normalizeFilter(in.Filter)
	if err != nil {
		return nil, err
	}
	enabled := true
	if in.Enabled != nil {
		enabled = *in.Enabled
	}
	row := &models.Hook{
		ID:      uuid.New(),
		OwnerID: ownerID, EventType: eventType, Filter: filter,
		Target: in.Target, TargetID: in.TargetID, Enabled: enabled,
	}
	if err := s.db.WithContext(ctx).Create(row).Error; err != nil {
		return nil, err
	}
	return row, nil
}

func (s *Service) List(ctx context.Context, ownerID uuid.UUID) ([]models.Hook, error) {
	var rows []models.Hook
	err := assets.Scope("hooks").Own(ownerID).
		Apply(s.db.WithContext(ctx).Model(&models.Hook{})).
		Order("created_at DESC").
		Find(&rows).Error
	return rows, err
}

func (s *Service) Get(ctx context.Context, ownerID, id uuid.UUID) (*models.Hook, error) {
	var row models.Hook
	err := assets.Scope("hooks").Own(ownerID).
		Apply(s.db.WithContext(ctx).Model(&models.Hook{})).
		Where("id = ?", id).
		First(&row).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &row, nil
}

func (s *Service) Update(ctx context.Context, ownerID, id uuid.UUID, in UpdateInput) (*models.Hook, error) {
	if _, err := s.Get(ctx, ownerID, id); err != nil {
		return nil, err
	}
	updates := map[string]any{}
	if in.EventType != nil {
		eventType := strings.TrimSpace(*in.EventType)
		if eventType == "" {
			return nil, errors.New("event_type is required")
		}
		updates["event_type"] = eventType
	}
	if in.Filter != nil {
		filter, err := normalizeFilter(*in.Filter)
		if err != nil {
			return nil, err
		}
		updates["filter"] = filter
	}
	if in.Target != nil || in.TargetID != nil {
		target := models.HookTarget("")
		targetID := uuid.Nil
		var current models.Hook
		if err := s.db.WithContext(ctx).First(&current, "id = ? AND owner_id = ?", id, ownerID).Error; err != nil {
			return nil, err
		}
		target = current.Target
		targetID = current.TargetID
		if in.Target != nil {
			target = *in.Target
		}
		if in.TargetID != nil {
			targetID = *in.TargetID
		}
		if err := validateTarget(target, targetID); err != nil {
			return nil, err
		}
		updates["target"] = target
		updates["target_id"] = targetID
	}
	if in.Enabled != nil {
		updates["enabled"] = *in.Enabled
	}
	if len(updates) > 0 {
		if err := s.db.WithContext(ctx).Model(&models.Hook{}).
			Where("id = ? AND owner_id = ?", id, ownerID).
			Updates(updates).Error; err != nil {
			return nil, err
		}
	}
	return s.Get(ctx, ownerID, id)
}

func (s *Service) Delete(ctx context.Context, ownerID, id uuid.UUID) error {
	res := s.db.WithContext(ctx).Where("id = ? AND owner_id = ?", id, ownerID).Delete(&models.Hook{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

func validateTarget(target models.HookTarget, targetID uuid.UUID) error {
	switch target {
	case models.HookTargetScript, models.HookTargetSkill:
	default:
		return errors.New("target must be script or skill")
	}
	if targetID == uuid.Nil {
		return errors.New("target_id is required")
	}
	return nil
}

func normalizeFilter(raw json.RawMessage) (string, error) {
	if len(raw) == 0 {
		return "{}", nil
	}
	var obj map[string]any
	if err := json.Unmarshal(raw, &obj); err != nil {
		return "", err
	}
	normalized, err := json.Marshal(obj)
	if err != nil {
		return "", err
	}
	return string(normalized), nil
}
