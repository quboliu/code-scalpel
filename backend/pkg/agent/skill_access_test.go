package agent

import (
	"errors"
	"testing"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestVisibleSkillsArePublicOrOwned(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)
	owner := uuid.New()
	actor := uuid.New()

	seedSkill(t, store, "public-from-owner", models.SkillTargetCodeset, "", models.SkillVisibilityPublic, owner)
	seedSkill(t, store, "private-from-owner", models.SkillTargetCodeset, "", models.SkillVisibilityPrivate, owner)
	seedSkill(t, store, "private-from-actor", models.SkillTargetCodeset, "", models.SkillVisibilityPrivate, actor)

	skills, err := store.ListVisibleSkills(actor, SkillFilter{})
	if err != nil {
		t.Fatalf("ListVisibleSkills: %v", err)
	}
	got := slugSet(skills)
	if !got["public-from-owner"] || !got["private-from-actor"] || got["private-from-owner"] {
		t.Fatalf("visible skills = %v, want public + own private only", got)
	}

	if _, err := store.GetVisibleSkillBySlug(actor, "private-from-owner"); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatalf("GetVisibleSkillBySlug(other private) error = %v, want not found", err)
	}
	if _, err := store.GetVisibleSkillBySlug(actor, "public-from-owner"); err != nil {
		t.Fatalf("GetVisibleSkillBySlug(public): %v", err)
	}
	if _, err := store.GetVisibleSkillBySlug(actor, "private-from-actor"); err != nil {
		t.Fatalf("GetVisibleSkillBySlug(own private): %v", err)
	}
}

func TestVisibleSkillsFailClosedWithoutActor(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)
	seedSkill(t, store, "public-skill", models.SkillTargetCodeset, "", models.SkillVisibilityPublic, uuid.New())

	skills, err := store.ListVisibleSkills(uuid.Nil, SkillFilter{})
	if err != nil {
		t.Fatalf("ListVisibleSkills(nil): %v", err)
	}
	if len(skills) != 0 {
		t.Fatalf("ListVisibleSkills(nil) = %v, want empty", slugSet(skills))
	}
	if _, err := store.GetVisibleSkillBySlug(uuid.Nil, "public-skill"); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatalf("GetVisibleSkillBySlug(nil) error = %v, want not found", err)
	}
}

func TestCanUseSkillAllowsPublicOrOwnerOnly(t *testing.T) {
	owner := uuid.New()
	other := uuid.New()
	public := &models.Skill{OwnerID: owner, Visibility: models.SkillVisibilityPublic}
	private := &models.Skill{OwnerID: owner, Visibility: models.SkillVisibilityPrivate}

	if !CanUseSkill(other, public) || !CanUseSkill(owner, private) || CanUseSkill(other, private) || CanUseSkill(uuid.Nil, public) {
		t.Fatal("CanUseSkill must allow public or owner, and fail closed otherwise")
	}
}
