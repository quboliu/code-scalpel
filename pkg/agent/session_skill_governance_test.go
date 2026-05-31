package agent

import (
	"strings"
	"testing"

	"github.com/google/uuid"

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
		Visibility:    models.SkillVisibilitySystem,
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
	if copied.OwnerID == nil || *copied.OwnerID != ownerID {
		t.Fatalf("copied owner_id = %v, want %s", copied.OwnerID, ownerID)
	}

	var stored models.Skill
	if err := db.First(&stored, "id = ?", copied.ID).Error; err != nil {
		t.Fatalf("load copied skill: %v", err)
	}
	if stored.Namespace != models.SkillNamespaceDoc {
		t.Fatalf("stored copied namespace = %q, want %q", stored.Namespace, models.SkillNamespaceDoc)
	}
}

func TestUpdateSkillRejectsSystemVisibility(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)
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
		Visibility:    models.SkillVisibilitySystem,
		Status:        models.SkillStatusActive,
	}
	if err := db.Create(&source).Error; err != nil {
		t.Fatalf("seed source skill: %v", err)
	}

	err := store.UpdateSkill(source.ID, map[string]any{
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
