package agent

import (
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// seedSkill 是 ListSkillsFiltered 测试用的便捷 seeder。
func seedSkill(t *testing.T, store *SessionStore, slug, targetType, engine, visibility string, owner uuid.UUID) {
	t.Helper()
	cfg := "{}"
	if engine != "" {
		cfg = `{"engine":"` + engine + `"}`
	}
	sk := models.Skill{
		Slug:          slug,
		Name:          slug,
		Namespace:     models.SkillNamespaceDraw,
		Category:      models.SkillCategoryGeneration,
		TargetType:    targetType,
		ExecutionMode: models.SkillModeFreeform,
		AllowedTools:  "[]",
		Steps:         "[]",
		Config:        cfg,
		OutputFormat:  models.SkillOutputReport,
		Visibility:    visibility,
		OwnerID:       owner,
		Status:        models.SkillStatusActive,
	}
	if err := store.db.Create(&sk).Error; err != nil {
		t.Fatalf("seed skill %s: %v", slug, err)
	}
}

// TestListSkillsFiltered 验证 / 命令上下文过滤（ADR 0015 §七）：
// target_type、engine（config->>'engine'）、scope（system + 自有）。
func TestListSkillsFiltered(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)

	me := uuid.New()
	other := uuid.New()

	seedSkill(t, store, "draw-mermaid-sys", models.SkillTargetDraw, "mermaid", models.SkillVisibilityPublic, uuid.Nil)
	seedSkill(t, store, "draw-d2-sys", models.SkillTargetDraw, "d2", models.SkillVisibilityPublic, uuid.Nil)
	seedSkill(t, store, "draw-mine", models.SkillTargetDraw, "mermaid", models.SkillVisibilityPrivate, me)
	seedSkill(t, store, "draw-others", models.SkillTargetDraw, "mermaid", models.SkillVisibilityPrivate, other)
	seedSkill(t, store, "doc-sys", models.SkillTargetDocument, "", models.SkillVisibilityPublic, uuid.Nil)

	// newTestDB 预 seed 了若干 strategy skill（codeset target_type），不属于 draw，
	// 故下面按 slug 集合断言而非绝对总数，避免与预置数据耦合。

	// target_type=draw：恰好我 seed 的 4 个 draw skill。
	draw, err := store.ListSkillsFiltered(SkillFilter{TargetType: models.SkillTargetDraw})
	if err != nil {
		t.Fatalf("target_type filter: %v", err)
	}
	if got := slugSet(draw); len(got) != 4 ||
		!got["draw-mermaid-sys"] || !got["draw-d2-sys"] || !got["draw-mine"] || !got["draw-others"] {
		t.Fatalf("target_type=draw slugs = %v, want 4 draw skills", got)
	}

	// target_type=draw + engine=mermaid：sys + mine + others = 3。验证 config->>'engine' 过滤。
	mermaid, err := store.ListSkillsFiltered(SkillFilter{TargetType: models.SkillTargetDraw, Engine: "mermaid"})
	if err != nil {
		t.Fatalf("engine filter: %v", err)
	}
	if got := slugSet(mermaid); len(got) != 3 || got["draw-d2-sys"] {
		t.Fatalf("engine=mermaid slugs = %v, want 3 mermaid skills (no d2)", got)
	}

	// + scope(me)：排除 other 的私有 → mermaid-sys + mine = 2。
	scoped, err := store.ListSkillsFiltered(SkillFilter{
		TargetType: models.SkillTargetDraw, Engine: "mermaid", UserID: me,
	})
	if err != nil {
		t.Fatalf("scoped filter: %v", err)
	}
	got := slugSet(scoped)
	if len(got) != 2 || got["draw-others"] || !got["draw-mermaid-sys"] || !got["draw-mine"] {
		t.Fatalf("scope=me slugs = %v, want {draw-mermaid-sys, draw-mine}", got)
	}
}

func slugSet(sks []models.Skill) map[string]bool {
	out := make(map[string]bool, len(sks))
	for _, s := range sks {
		out[s.Slug] = true
	}
	return out
}
