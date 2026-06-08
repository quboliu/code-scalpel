package agent

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestFinalizeCardStrategyOutputArtifactSkipsSynthesis(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)
	engine := NewEngine(&panicLLM{}, "test-model", &mockExecutor{results: map[string]string{}}, store, testConfig(30*time.Second))
	userID := uuid.New()
	skill := seedFinalizeSkill(t, db, models.SkillOutputArtifact)
	session, err := store.CreateCardSession(nil, userID, &skill, "{}", nil, "")
	if err != nil {
		t.Fatalf("CreateCardSession: %v", err)
	}

	status := engine.finalizeCardStrategyOutput(context.Background(), cardStrategyOutputParams{
		SessionID: session.ID,
		Strategy:  &Strategy{Description: "should not synthesize"},
		Skill:     &skill,
		Vars:      map[string]string{"output_language": "zh"},
		StepNum:   3,
	})

	if status != "success" {
		t.Fatalf("status = %q, want success", status)
	}
	stored, err := store.GetSession(session.ID)
	if err != nil {
		t.Fatalf("GetSession: %v", err)
	}
	if stored.Status != models.AgentStatusSuccess {
		t.Fatalf("session status = %q, want success", stored.Status)
	}
	if stored.Result != "" {
		t.Fatalf("session result = %q, want empty", stored.Result)
	}
	if stored.StepCount != 3 {
		t.Fatalf("step_count = %d, want 3", stored.StepCount)
	}
}

func TestFinalizeCardStrategyOutputReportSynthesizesAndSavesResult(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)
	llm := &mockLLM{responses: []string{"# Strategy Report"}}
	engine := NewEngine(llm, "test-model", &mockExecutor{results: map[string]string{}}, store, testConfig(30*time.Second))
	userID := uuid.New()
	skill := seedFinalizeSkill(t, db, models.SkillOutputReport)
	session, err := store.CreateCardSession(nil, userID, &skill, "{}", nil, "")
	if err != nil {
		t.Fatalf("CreateCardSession: %v", err)
	}

	status := engine.finalizeCardStrategyOutput(context.Background(), cardStrategyOutputParams{
		SessionID: session.ID,
		Strategy:  &Strategy{Description: "write report", Prompt: "extra prompt"},
		Skill:     &skill,
		Vars:      map[string]string{"output_language": "en"},
		History: []stepRecord{
			{Number: 1, ToolName: "list_packages", Status: "success", Output: `{"packages":["main"]}`},
		},
		StepNum: 1,
	})

	if status != "success" {
		t.Fatalf("status = %q, want success", status)
	}
	if llm.callCount != 1 {
		t.Fatalf("llm callCount = %d, want 1", llm.callCount)
	}
	stored, err := store.GetSession(session.ID)
	if err != nil {
		t.Fatalf("GetSession: %v", err)
	}
	if stored.Status != models.AgentStatusSuccess {
		t.Fatalf("session status = %q, want success", stored.Status)
	}
	if stored.Result != "# Strategy Report" {
		t.Fatalf("session result = %q", stored.Result)
	}
	if stored.StepCount != 1 {
		t.Fatalf("step_count = %d, want 1", stored.StepCount)
	}
}

func seedFinalizeSkill(t *testing.T, db *gorm.DB, outputFormat string) models.Skill {
	t.Helper()
	skill := models.Skill{
		Slug:          "finalize-" + outputFormat,
		Name:          "Finalize " + outputFormat,
		Namespace:     models.SkillNamespaceCode,
		Category:      models.SkillCategoryAnalysis,
		TargetType:    models.SkillTargetCodeset,
		ExecutionMode: models.SkillModeStrategy,
		AllowedTools:  "[]",
		Steps:         "[]",
		Config:        "{}",
		OutputFormat:  outputFormat,
		Visibility:    models.SkillVisibilitySystem,
		Status:        models.SkillStatusActive,
	}
	if err := db.Create(&skill).Error; err != nil {
		t.Fatalf("seed skill: %v", err)
	}
	return skill
}
