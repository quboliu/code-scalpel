package agent

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestProfileCardStrategyLifecycleNoopsForRegularSkill(t *testing.T) {
	lifecycle := newProfileCardStrategyLifecycle(nil, &models.Skill{Slug: "regular_strategy"})

	report, ok := lifecycle.finalizeReport(context.Background(), profileCardStrategyReportParams{
		Report: "raw report",
	})

	if !ok {
		t.Fatal("ok = false, want true")
	}
	if report != "raw report" {
		t.Fatalf("report = %q, want raw report", report)
	}
	lifecycle.markPhase(context.Background(), uuid.New(), models.SpaceProfilePhaseTools)
	lifecycle.markFailedIfNeeded(uuid.New(), uuid.NewString(), "failed")
}

func TestProfileCardStrategyLifecycleRetriesAndFailsInvalidReport(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)
	llm := &mockLLM{responses: []string{"still not a markdown heading"}}
	engine := NewEngine(llm, "test-model", &mockExecutor{results: map[string]string{}}, store, testConfig(30*time.Second))
	skill := seedFinalizeSkill(t, db, models.SkillOutputReport)
	session, err := store.CreateCardSession(nil, uuid.New(), &skill, "{}", nil, "en")
	if err != nil {
		t.Fatalf("CreateCardSession: %v", err)
	}
	lifecycle := newProfileCardStrategyLifecycle(engine, &models.Skill{Slug: projectProfileCardSkillSlug})

	report, ok := lifecycle.finalizeReport(context.Background(), profileCardStrategyReportParams{
		SessionID:      session.ID,
		Strategy:       &Strategy{Description: "profile card", Prompt: "base prompt"},
		Report:         "not a markdown heading",
		OutputLanguage: "en",
		StepNum:        2,
	})

	if ok {
		t.Fatal("ok = true, want false")
	}
	if report != "" {
		t.Fatalf("report = %q, want empty", report)
	}
	if llm.callCount != 1 {
		t.Fatalf("llm callCount = %d, want 1", llm.callCount)
	}
	stored, err := store.GetSession(session.ID)
	if err != nil {
		t.Fatalf("GetSession: %v", err)
	}
	if stored.Status != models.AgentStatusFailed {
		t.Fatalf("status = %q, want failed", stored.Status)
	}
	if !strings.Contains(stored.ErrorMsg, "profile-card validation failed") {
		t.Fatalf("error = %q", stored.ErrorMsg)
	}
	if stored.StepCount != 2 {
		t.Fatalf("step_count = %d, want 2", stored.StepCount)
	}
}
