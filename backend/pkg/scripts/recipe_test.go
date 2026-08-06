package scripts

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/google/uuid"
)

func TestValidateRecipeRejectsUnknownAction(t *testing.T) {
	_, err := ValidateRecipeRaw(json.RawMessage(`{"steps":[{"action":"shell","params":{}}]}`))
	if err == nil {
		t.Fatal("ValidateRecipeRaw error = nil, want unknown action rejection")
	}
}

func TestExecutorRunsActionsInOrder(t *testing.T) {
	runner := &mockRunner{}
	recipe, err := ValidateRecipeRaw(json.RawMessage(`{"steps":[
		{"action":"notify","params":{"summary":"a"}},
		{"action":"write_memory","params":{"title":"t","content":"c"}}
	]}`))
	if err != nil {
		t.Fatalf("ValidateRecipeRaw: %v", err)
	}
	err = NewExecutor(runner).Execute(context.Background(), ExecutionContext{OwnerID: uuid.New()}, recipe)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	got := runner.calls
	want := "notify,write_memory"
	if got != want {
		t.Fatalf("calls = %q, want %q", got, want)
	}
}

type mockRunner struct {
	calls string
}

func (m *mockRunner) add(name string) {
	if m.calls != "" {
		m.calls += ","
	}
	m.calls += name
}

func (m *mockRunner) RerunArtifactTrack(context.Context, uuid.UUID, json.RawMessage) error {
	m.add("rerun_artifact_track")
	return nil
}
func (m *mockRunner) RefreshLexicon(context.Context, uuid.UUID, json.RawMessage) error {
	m.add("refresh_lexicon")
	return nil
}
func (m *mockRunner) RunSkill(context.Context, uuid.UUID, json.RawMessage) error {
	m.add("run_skill")
	return nil
}
func (m *mockRunner) WriteMemory(context.Context, uuid.UUID, json.RawMessage) error {
	m.add("write_memory")
	return nil
}
func (m *mockRunner) Notify(context.Context, uuid.UUID, json.RawMessage) error {
	m.add("notify")
	return nil
}
