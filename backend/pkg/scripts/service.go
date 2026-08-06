package scripts

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

var (
	ErrNotFound = errors.New("script not found")
	ErrDisabled = errors.New("script is disabled")
)

type Service struct {
	db *gorm.DB
}

func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

type CreateInput struct {
	Name        string          `json:"name"`
	Description string          `json:"description"`
	Visibility  string          `json:"visibility"`
	Recipe      json.RawMessage `json:"recipe"`
	Enabled     *bool           `json:"enabled"`
}

type UpdateInput struct {
	Name        *string          `json:"name"`
	Description *string          `json:"description"`
	Visibility  *string          `json:"visibility"`
	Recipe      *json.RawMessage `json:"recipe"`
	Enabled     *bool            `json:"enabled"`
}

func (s *Service) Create(ctx context.Context, ownerID uuid.UUID, in CreateInput) (*models.Script, error) {
	if ownerID == uuid.Nil {
		return nil, errors.New("owner_id is required")
	}
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, errors.New("name is required")
	}
	recipe, err := ValidateRecipeRaw(in.Recipe)
	if err != nil {
		return nil, err
	}
	recipeJSON, err := MarshalRecipe(recipe)
	if err != nil {
		return nil, err
	}
	visibility := normalizeVisibility(in.Visibility)
	if visibility == "" {
		return nil, errors.New("visibility must be private or public")
	}
	enabled := true
	if in.Enabled != nil {
		enabled = *in.Enabled
	}
	row := &models.Script{
		ID:          uuid.New(),
		OwnerID:     ownerID,
		Name:        name,
		Description: strings.TrimSpace(in.Description),
		Visibility:  visibility,
		Recipe:      recipeJSON,
		Enabled:     enabled,
	}
	if err := s.db.WithContext(ctx).Create(row).Error; err != nil {
		return nil, err
	}
	return row, nil
}

func (s *Service) List(ctx context.Context, ownerID uuid.UUID) ([]models.Script, error) {
	var rows []models.Script
	err := assets.Scope("scripts").Own(ownerID).
		Apply(s.db.WithContext(ctx).Model(&models.Script{})).
		Order("created_at DESC").
		Find(&rows).Error
	return rows, err
}

func (s *Service) Get(ctx context.Context, ownerID, id uuid.UUID) (*models.Script, error) {
	var row models.Script
	err := assets.Scope("scripts").Own(ownerID).
		Apply(s.db.WithContext(ctx).Model(&models.Script{})).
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

func (s *Service) Update(ctx context.Context, ownerID, id uuid.UUID, in UpdateInput) (*models.Script, error) {
	row, err := s.Get(ctx, ownerID, id)
	if err != nil {
		return nil, err
	}
	updates := map[string]any{}
	if in.Name != nil {
		name := strings.TrimSpace(*in.Name)
		if name == "" {
			return nil, errors.New("name is required")
		}
		updates["name"] = name
	}
	if in.Description != nil {
		updates["description"] = strings.TrimSpace(*in.Description)
	}
	if in.Visibility != nil {
		visibility := normalizeVisibility(*in.Visibility)
		if visibility == "" {
			return nil, errors.New("visibility must be private or public")
		}
		updates["visibility"] = visibility
	}
	if in.Recipe != nil {
		recipe, err := ValidateRecipeRaw(*in.Recipe)
		if err != nil {
			return nil, err
		}
		recipeJSON, err := MarshalRecipe(recipe)
		if err != nil {
			return nil, err
		}
		updates["recipe"] = recipeJSON
	}
	if in.Enabled != nil {
		updates["enabled"] = *in.Enabled
	}
	if len(updates) > 0 {
		if err := s.db.WithContext(ctx).Model(&models.Script{}).
			Where("id = ? AND owner_id = ?", row.ID, ownerID).
			Updates(updates).Error; err != nil {
			return nil, err
		}
	}
	return s.Get(ctx, ownerID, id)
}

func (s *Service) Delete(ctx context.Context, ownerID, id uuid.UUID) error {
	res := s.db.WithContext(ctx).Where("id = ? AND owner_id = ?", id, ownerID).Delete(&models.Script{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Service) LoadEnabled(ctx context.Context, ownerID, id uuid.UUID) (*models.Script, Recipe, error) {
	row, err := s.Get(ctx, ownerID, id)
	if err != nil {
		return nil, Recipe{}, err
	}
	if !row.Enabled {
		return nil, Recipe{}, ErrDisabled
	}
	recipe, err := ValidateRecipeRaw(json.RawMessage(row.Recipe))
	if err != nil {
		return nil, Recipe{}, fmt.Errorf("stored recipe invalid: %w", err)
	}
	return row, recipe, nil
}

func normalizeVisibility(v string) string {
	switch strings.TrimSpace(v) {
	case "", models.ScriptVisibilityPrivate:
		return models.ScriptVisibilityPrivate
	case models.ScriptVisibilityPublic:
		return models.ScriptVisibilityPublic
	default:
		return ""
	}
}
