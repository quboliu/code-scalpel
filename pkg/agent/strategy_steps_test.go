package agent

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestRunCardStrategyStepsAccumulatesStepOutputsIntoVars(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)
	engine := NewEngine(&mockLLM{responses: []string{"unused"}}, "test-model", &mockExecutor{
		results: map[string]string{
			"first_tool":  `{"value":"first"}`,
			"second_tool": `{"value":"second"}`,
		},
	}, store, testConfig(30*time.Second))
	skill := seedFinalizeSkill(t, db, models.SkillOutputReport)
	session := seedStrategyStepSession(t, store, skill)
	vars := map[string]string{"project_id": "project-123"}

	result := engine.runCardStrategySteps(context.Background(), cardStrategyStepParams{
		SessionID: session.ID,
		Skill:     &skill,
		Strategy: &Strategy{Steps: []StrategyStep{
			{ToolName: "first_tool", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "second_tool", ArgsTemplate: `{"previous":{{step.first_tool}}}`},
		}},
		Vars: vars,
	})

	if !result.Completed {
		t.Fatal("Completed = false, want true")
	}
	if result.StepNum != 2 {
		t.Fatalf("StepNum = %d, want 2", result.StepNum)
	}
	if len(result.History) != 2 {
		t.Fatalf("history len = %d, want 2", len(result.History))
	}
	if vars["step.first_tool"] != `{"value":"first"}` {
		t.Fatalf("step.first_tool = %q", vars["step.first_tool"])
	}
	if vars["step.second_tool"] != `{"value":"second"}` {
		t.Fatalf("step.second_tool = %q", vars["step.second_tool"])
	}
}

func TestRunCardStrategyStepsStopsWhenSessionCancelled(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)
	engine := NewEngine(&mockLLM{responses: []string{"unused"}}, "test-model", &mockExecutor{results: map[string]string{}}, store, testConfig(30*time.Second))
	skill := seedFinalizeSkill(t, db, models.SkillOutputReport)
	session := seedStrategyStepSession(t, store, skill)
	if err := store.SetCancelled(session.ID); err != nil {
		t.Fatalf("SetCancelled: %v", err)
	}

	result := engine.runCardStrategySteps(context.Background(), cardStrategyStepParams{
		SessionID: session.ID,
		Skill:     &skill,
		Strategy: &Strategy{Steps: []StrategyStep{
			{ToolName: "first_tool", ArgsTemplate: `{}`},
		}},
		Vars: map[string]string{},
	})

	if result.Completed {
		t.Fatal("Completed = true, want false")
	}
	if result.StepNum != 0 {
		t.Fatalf("StepNum = %d, want 0", result.StepNum)
	}
	stored, err := store.GetSession(session.ID)
	if err != nil {
		t.Fatalf("GetSession: %v", err)
	}
	if stored.Status != models.AgentStatusFailed {
		t.Fatalf("status = %q, want failed", stored.Status)
	}
	if stored.ErrorMsg != "cancelled by user" {
		t.Fatalf("error = %q", stored.ErrorMsg)
	}
}

func seedStrategyStepSession(t *testing.T, store *SessionStore, skill models.Skill) *models.AgentSession {
	t.Helper()
	session, err := store.CreateCardSession(nil, uuid.New(), &skill, "{}", nil, "")
	if err != nil {
		t.Fatalf("CreateCardSession: %v", err)
	}
	return session
}
