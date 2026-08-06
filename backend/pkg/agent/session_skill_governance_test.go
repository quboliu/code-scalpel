package agent

import (
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestCopySkillInheritsDocumentNamespace(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)
	source := models.Skill{
		Slug:          "doc-agent-source",
		Name:          "Doc Agent Source",
		Description:   "Source document skill",
		Namespace:     models.SkillNamespaceDoc,
		Category:      models.SkillCategoryGeneration,
		TargetType:    models.SkillTargetDocument,
		ExecutionMode: models.SkillModeFreeform,
		AllowedTools:  `["doc_read"]`,
		Steps:         `[]`,
		Prompt:        "Create a document.",
		Config:        `{"kind":"doc"}`,
		OutputFormat:  models.SkillOutputArtifact,
		Visibility:    models.SkillVisibilityPublic,
		Status:        models.SkillStatusActive,
		Icon:          "file-text",
		Color:         "blue",
	}
	if err := db.Create(&source).Error; err != nil {
		t.Fatalf("seed source skill: %v", err)
	}

	ownerID := uuid.New()
	copied, err := store.CopySkill(source.ID, "Private Doc Agent", "private-doc-agent", ownerID, nil)
	if err != nil {
		t.Fatalf("CopySkill: %v", err)
	}

	if copied.Namespace != models.SkillNamespaceDoc {
		t.Fatalf("copied namespace = %q, want %q", copied.Namespace, models.SkillNamespaceDoc)
	}
	if copied.TargetType != models.SkillTargetDocument {
		t.Fatalf("copied target_type = %q, want %q", copied.TargetType, models.SkillTargetDocument)
	}
	if copied.Visibility != models.SkillVisibilityPrivate {
		t.Fatalf("copied visibility = %q, want %q", copied.Visibility, models.SkillVisibilityPrivate)
	}
	if copied.Category != models.SkillCategoryCustom {
		t.Fatalf("copied category = %q, want %q", copied.Category, models.SkillCategoryCustom)
	}
	if copied.OwnerID != ownerID {
		t.Fatalf("copied owner_id = %v, want %s", copied.OwnerID, ownerID)
	}
	if copied.ForkedFromID == nil || *copied.ForkedFromID != source.ID {
		t.Fatalf("copied forked_from_id = %v, want %s", copied.ForkedFromID, source.ID)
	}

	var stored models.Skill
	if err := db.First(&stored, "id = ?", copied.ID).Error; err != nil {
		t.Fatalf("load copied skill: %v", err)
	}
	if stored.Namespace != models.SkillNamespaceDoc {
		t.Fatalf("stored copied namespace = %q, want %q", stored.Namespace, models.SkillNamespaceDoc)
	}
	if stored.ForkedFromID == nil || *stored.ForkedFromID != source.ID {
		t.Fatalf("stored copied forked_from_id = %v, want %s", stored.ForkedFromID, source.ID)
	}
}

func TestUpdateSkillRejectsSystemVisibility(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)
	// ADR 0019 S1：system/builtin skill = 平台账户持有（替代旧 owner_id NULL 语义）。
	platformID, err := assetcore.PlatformOwnerID(db)
	if err != nil {
		t.Fatalf("platform owner id: %v", err)
	}
	source := models.Skill{
		Slug:          "readonly-doc-agent",
		Name:          "Readonly Doc Agent",
		Namespace:     models.SkillNamespaceDoc,
		Category:      models.SkillCategoryGeneration,
		TargetType:    models.SkillTargetDocument,
		ExecutionMode: models.SkillModeFreeform,
		AllowedTools:  `[]`,
		Steps:         `[]`,
		Config:        `{}`,
		OutputFormat:  models.SkillOutputArtifact,
		Visibility:    models.SkillVisibilityPublic,
		Status:        models.SkillStatusActive,
		OwnerID:       platformID,
	}
	if err := db.Create(&source).Error; err != nil {
		t.Fatalf("seed source skill: %v", err)
	}

	err = store.UpdateSkill(source.ID, uuid.New(), map[string]any{
		"name":      "Edited Doc Agent",
		"namespace": models.SkillNamespaceCode,
	})
	if err == nil {
		t.Fatal("UpdateSkill error = nil, want system skill rejection")
	}
	if !strings.Contains(err.Error(), "cannot edit system") {
		t.Fatalf("UpdateSkill error = %q, want system skill rejection", err.Error())
	}

	var stored models.Skill
	if err := db.First(&stored, "id = ?", source.ID).Error; err != nil {
		t.Fatalf("load source skill: %v", err)
	}
	if stored.Name != "Readonly Doc Agent" {
		t.Fatalf("stored name = %q, want unchanged", stored.Name)
	}
	if stored.Namespace != models.SkillNamespaceDoc {
		t.Fatalf("stored namespace = %q, want unchanged %q", stored.Namespace, models.SkillNamespaceDoc)
	}
}

// TestUpdateSkillRejectsNonOwner 锁定 IDOR 修复：非 owner 不能改/删他人的私有 skill。
// （此前 UpdateSkill/DeleteSkill 只挡 system、无 owner 校验，任意登录用户可越权改他人私有 skill。）
func TestUpdateSkillRejectsNonOwner(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)
	owner := uuid.New()
	attacker := uuid.New()
	private := models.Skill{
		Slug:          "victim-private-skill",
		Name:          "Victim Private",
		Namespace:     models.SkillNamespaceCode,
		Category:      models.SkillCategoryCustom,
		TargetType:    models.SkillTargetCodeset,
		ExecutionMode: models.SkillModeFreeform,
		AllowedTools:  `[]`,
		Steps:         `[]`,
		Config:        `{}`,
		OutputFormat:  models.SkillOutputReport,
		Visibility:    models.SkillVisibilityPrivate,
		OwnerID:       owner,
		Status:        models.SkillStatusActive,
	}
	if err := db.Create(&private).Error; err != nil {
		t.Fatalf("seed private skill: %v", err)
	}

	// 攻击者改他人私有 skill → 必须被拒
	if err := store.UpdateSkill(private.ID, attacker, map[string]any{"name": "HACKED"}); err == nil {
		t.Fatal("UpdateSkill by non-owner = nil error, want rejection (IDOR)")
	}
	// 攻击者删他人私有 skill → 必须被拒
	if err := store.DeleteSkill(private.ID, attacker); err == nil {
		t.Fatal("DeleteSkill by non-owner = nil error, want rejection (IDOR)")
	}
	// owner 改自有 → 通过
	if err := store.UpdateSkill(private.ID, owner, map[string]any{"name": "Owner Edit"}); err != nil {
		t.Fatalf("UpdateSkill by owner failed: %v", err)
	}

	var stored models.Skill
	if err := db.First(&stored, "id = ?", private.ID).Error; err != nil {
		t.Fatalf("load skill: %v", err)
	}
	if stored.Name != "Owner Edit" {
		t.Fatalf("stored name = %q, want \"Owner Edit\" (attacker must not have changed it)", stored.Name)
	}
}
