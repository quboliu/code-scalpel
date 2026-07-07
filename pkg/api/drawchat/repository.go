package drawchat

import (
	"context"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Repository abstracts the persistence operation Service needs to look up a
// per-engine skill prompt (target_type=draw) from the skills table, isolating
// GORM from the Draw chat orchestration logic. Optional: Service falls back
// to the hardcoded drawtools.EngineCheatsheet when no Repository is attached
// (see WithDB / loadEngineSkillPrompt).
type Repository interface {
	// FindEngineSkill loads the active, public, target_type=draw skill whose
	// config->>'engine' matches engine (already normalized — lowercased and
	// trimmed — by the caller). Callers should use
	// errors.Is(err, gorm.ErrRecordNotFound) to detect a missing skill.
	FindEngineSkill(ctx context.Context, engine string) (*models.Skill, error)
}

// gormRepository is the GORM-backed implementation of Repository.
type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository builds a Repository backed by db.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

func (r *gormRepository) FindEngineSkill(ctx context.Context, engine string) (*models.Skill, error) {
	var sk models.Skill
	if err := r.db.WithContext(ctx).
		Where("target_type = ? AND config->>'engine' = ? AND status = ? AND visibility = ?",
			models.SkillTargetDraw,
			engine,
			models.SkillStatusActive,
			models.SkillVisibilityPublic).
		First(&sk).Error; err != nil {
		return nil, err
	}
	return &sk, nil
}
