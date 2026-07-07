package doccreation

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestCreateTemplateFromDraftSanitizesWorkbenchProvenance(t *testing.T) {
	db := newDocCreationTestDB(t)
	projectID := uuid.NewString()
	diagramID := uuid.NewString()
	markdown := "# 项目专用标题\n\n" +
		"正文引用项目 " + projectID + " [^wd-1]\n\n" +
		"api_key = sk-live-template-secret\n\n" +
		"<!-- workbench-doc-diagram: " + diagramID + " -->\n" +
		"```mermaid\nflowchart TD\nA-->B\n```\n\n" +
		"## 引用与证据\n\n" +
		"本文生成时使用以下系统证据：项目 [^wd-1]。\n\n" +
		"[^wd-1]: 项目来源 " + projectID
	fixture := seedDocCreationProposalFixture(t, db, markdown, "{}", "# Preview")
	svc := NewService(NewGormRepository(db))

	template, version, sanitized, removed, dlpRun, dlpFindings, err := svc.CreateTemplateFromDraft(context.Background(), fixture.UserID, fixture.DocumentID, CreateTemplateFromDraftRequest{
		Name:        "泛化模板",
		Slug:        "generalized-template",
		Description: "从成功文档生成",
		Sanitize:    true,
		Tags:        []string{"stage10"},
	})
	if err != nil {
		t.Fatalf("CreateTemplateFromDraft: %v", err)
	}
	if template.Visibility != models.DocumentTemplateVisibilityPrivate || template.OwnerID != fixture.UserID {
		t.Fatalf("unexpected template ownership: %+v", template)
	}
	if template.DefaultVersionID == nil || *template.DefaultVersionID != version.ID {
		t.Fatalf("default_version_id = %v, want %s", template.DefaultVersionID, version.ID)
	}
	if !sanitized || len(removed) == 0 {
		t.Fatalf("expected sanitizer markers, sanitized=%v removed=%v", sanitized, removed)
	}
	if dlpRun == nil {
		t.Fatalf("expected DLP scan run")
	}
	if len(dlpFindings) == 0 {
		t.Fatalf("expected DLP findings for project UUID and provenance")
	}
	if !strings.Contains(version.BodyMarkdown, "# {{ title }}") {
		t.Fatalf("template title was not generalized:\n%s", version.BodyMarkdown)
	}
	for _, forbidden := range []string{projectID, diagramID, "sk-live-template-secret", "workbench-doc-diagram", "[^wd-1]:"} {
		if strings.Contains(version.BodyMarkdown, forbidden) {
			t.Fatalf("template body still contains %q:\n%s", forbidden, version.BodyMarkdown)
		}
	}
	templates, total, err := svc.ListTemplates(fixture.UserID, "")
	if err != nil {
		t.Fatalf("ListTemplates: %v", err)
	}
	if total != 1 || templates[0].ID != version.ID {
		t.Fatalf("ListTemplates total=%d templates=%+v, want version %s", total, templates, version.ID)
	}
}

func TestCreatePlanAddsTemplateRecommendation(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	userID := uuid.New()
	template := models.DocumentTemplate{
		ID:         uuid.New(),
		Slug:       "prd",
		Name:       "PRD",
		Tags:       "[]",
		Visibility: models.DocumentTemplateVisibilityPrivate,
		OwnerID:    userID,
		Status:     models.DocumentTemplateStatusActive,
	}
	version := models.DocumentTemplateVersion{
		ID:              uuid.New(),
		TemplateID:      template.ID,
		VersionNo:       1,
		BodyMarkdown:    "# {{ title }}",
		VariablesSchema: "{}",
		DiagramSlots:    "[]",
		SampleContext:   "{}",
		Status:          models.DocumentTemplateStatusActive,
		CreatedBy:       &userID,
	}
	if err := db.Create(&template).Error; err != nil {
		t.Fatalf("create template: %v", err)
	}
	if err := db.Create(&version).Error; err != nil {
		t.Fatalf("create template version: %v", err)
	}

	plan, err := svc.CreatePlan(userID, CreatePlanRequest{
		Goal:     "生成 PRD",
		PlanJSON: json.RawMessage(`{"ui_mode":"live"}`),
	})
	if err != nil {
		t.Fatalf("CreatePlan: %v", err)
	}
	var payload map[string]any
	if err := json.Unmarshal([]byte(plan.PlanJSON), &payload); err != nil {
		t.Fatalf("plan_json invalid: %v", err)
	}
	recommendation, ok := payload["template_recommendation"].(map[string]any)
	if !ok {
		t.Fatalf("missing template_recommendation: %v", payload)
	}
	if recommendation["template_version_id"] != version.ID.String() || recommendation["selected"] != false {
		t.Fatalf("unexpected recommendation: %v", recommendation)
	}
}
