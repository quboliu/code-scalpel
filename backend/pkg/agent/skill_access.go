package agent

import (
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// ListVisibleSkills returns only skills that the authenticated actor may use:
// the actor's own skills and community-public skills. Filters may narrow this
// set but can never broaden it.
func (s *SessionStore) ListVisibleSkills(actor uuid.UUID, filter SkillFilter) ([]models.Skill, error) {
	if actor == uuid.Nil {
		return []models.Skill{}, nil
	}
	filter.UserID = actor
	return s.ListSkillsFiltered(filter)
}

// GetVisibleSkillBySlug loads an active skill only when actor may read it.
// A missing actor intentionally looks identical to a missing skill.
func (s *SessionStore) GetVisibleSkillBySlug(actor uuid.UUID, slug string) (*models.Skill, error) {
	if actor == uuid.Nil {
		return nil, gorm.ErrRecordNotFound
	}

	var skill models.Skill
	err := s.db.Where("slug = ? AND status = ?", strings.TrimSpace(slug), models.SkillStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.SkillVisibilityPublic}).Visible(actor).Gorm()).
		First(&skill).Error
	if err != nil {
		return nil, err
	}
	return &skill, nil
}

// ListVisibleSkills exposes the actor-scoped list at the Engine boundary so
// HTTP callers never need to reach into SessionStore.
func (e *Engine) ListVisibleSkills(actor uuid.UUID, filter SkillFilter) ([]models.Skill, error) {
	return e.store.ListVisibleSkills(actor, filter)
}

// GetVisibleSkill exposes the actor-scoped detail lookup at the Engine
// boundary. It is also the lookup required before a user-triggered run.
func (e *Engine) GetVisibleSkill(actor uuid.UUID, slug string) (*models.Skill, error) {
	return e.store.GetVisibleSkillBySlug(actor, slug)
}

// CanUseSkill is the defense-in-depth predicate for execution entry points.
// It preserves the product rule that public skills are runnable by everyone;
// private skills are runnable only by their owner.
func CanUseSkill(actor uuid.UUID, skill *models.Skill) bool {
	return actor != uuid.Nil && skill != nil &&
		assets.CanRead(actor, skill.OwnerID, skill.Visibility == models.SkillVisibilityPublic)
}
