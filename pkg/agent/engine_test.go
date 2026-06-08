package agent

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// mockLLM is a test double for CompletionProvider.
type mockLLM struct {
	responses []string
	callCount int
}

func (m *mockLLM) Name() string    { return "mock" }
func (m *mockLLM) Available() bool { return true }
func (m *mockLLM) Complete(_ context.Context, _ CompletionRequest) (*CompletionResult, error) {
	idx := m.callCount
	if idx >= len(m.responses) {
		idx = len(m.responses) - 1
	}
	m.callCount++
	return &CompletionResult{
		Provider: "mock",
		Model:    "mock-v1",
		Content:  m.responses[idx],
	}, nil
}

// mockExecutor is a test double for ToolExecutor.
type mockExecutor struct {
	results map[string]string
}

func (m *mockExecutor) ListTools() []string {
	keys := make([]string, 0, len(m.results))
	for k := range m.results {
		keys = append(keys, k)
	}
	return keys
}

func (m *mockExecutor) ListToolInfos() []ToolInfo {
	var infos []ToolInfo
	for k := range m.results {
		infos = append(infos, ToolInfo{Name: k, Description: "test tool"})
	}
	return infos
}

func (m *mockExecutor) Execute(_ context.Context, toolName string, _ string) (string, error) {
	if result, ok := m.results[toolName]; ok {
		return result, nil
	}
	return `{"result":"ok"}`, nil
}

func TestParseSkillRunInput(t *testing.T) {
	sourceJobID := uuid.New()

	got := parseSkillRunInput(`{"goal":"写一份文档","source_job_id":"` + sourceJobID.String() + `","output_language":"zh"}`)

	if got.Goal != "写一份文档" {
		t.Fatalf("Goal = %q", got.Goal)
	}
	if got.SourceJobID == nil || *got.SourceJobID != sourceJobID {
		t.Fatalf("SourceJobID = %v, want %s", got.SourceJobID, sourceJobID)
	}
	if got.OutputLanguage != "zh" {
		t.Fatalf("OutputLanguage = %q, want zh", got.OutputLanguage)
	}
}

func TestParseSkillRunInputZeroValueOnInvalidInput(t *testing.T) {
	for _, inputJSON := range []string{
		"",
		"not-json",
		`{"goal":123,"source_job_id":"not-uuid","output_language":true}`,
	} {
		t.Run(inputJSON, func(t *testing.T) {
			got := parseSkillRunInput(inputJSON)

			if got.Goal != "" {
				t.Fatalf("Goal = %q, want empty", got.Goal)
			}
			if got.SourceJobID != nil {
				t.Fatalf("SourceJobID = %v, want nil", got.SourceJobID)
			}
			if got.OutputLanguage != "" {
				t.Fatalf("OutputLanguage = %q, want empty", got.OutputLanguage)
			}
		})
	}
}

func TestPrepareFreeformSkillOptions(t *testing.T) {
	base := map[string]string{
		"output_language":     "zh",
		"skill_allowed_tools": "already_narrow",
	}
	skill := &models.Skill{
		Slug:         "doc-global-agent",
		Prompt:       "写作方法论",
		AllowedTools: `["generate_with_template","persist_artifact"]`,
	}

	got := prepareFreeformSkillOptions(base, skill)

	if got["skill_mode"] != "true" {
		t.Fatalf("skill_mode = %q, want true", got["skill_mode"])
	}
	if got["skill_slug"] != skill.Slug {
		t.Fatalf("skill_slug = %q, want %q", got["skill_slug"], skill.Slug)
	}
	if got["skill_prompt"] != skill.Prompt {
		t.Fatalf("skill_prompt = %q, want %q", got["skill_prompt"], skill.Prompt)
	}
	if got["output_language"] != "zh" {
		t.Fatalf("output_language = %q, want zh", got["output_language"])
	}
	if got["skill_allowed_tools"] != "already_narrow" {
		t.Fatalf("skill_allowed_tools = %q, want caller-pinned value", got["skill_allowed_tools"])
	}
	if _, ok := base["skill_mode"]; ok {
		t.Fatal("base options were mutated")
	}
}

func TestPrepareFreeformSkillOptionsSetsAllowedTools(t *testing.T) {
	skill := &models.Skill{
		Slug:         "doc-global-agent",
		AllowedTools: `[" generate_with_template ","persist_artifact",""]`,
	}

	got := prepareFreeformSkillOptions(nil, skill)

	if got["skill_allowed_tools"] != "generate_with_template,persist_artifact" {
		t.Fatalf("skill_allowed_tools = %q", got["skill_allowed_tools"])
	}
}

func TestPrepareFreeformSkillOptionsWildcardDoesNotNarrowTools(t *testing.T) {
	for _, allowedTools := range []string{`["*"]`, `["read_graph","*"]`, `[]`, `not-json`} {
		t.Run(allowedTools, func(t *testing.T) {
			skill := &models.Skill{
				Slug:         "doc-global-agent",
				AllowedTools: allowedTools,
			}

			got := prepareFreeformSkillOptions(nil, skill)

			if _, ok := got["skill_allowed_tools"]; ok {
				t.Fatalf("skill_allowed_tools should be absent for allowed_tools=%s", allowedTools)
			}
		})
	}
}

func TestRunSkillGlobalCreatesSessionWithoutProject(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)
	engine := NewEngine(
		&mockLLM{responses: []string{`{"done":true,"reasoning":"done"}`, "# Agent result"}},
		"test-model",
		&mockExecutor{results: map[string]string{}},
		store,
		testConfig(30*time.Second),
	)
	userID := uuid.New()
	skill := models.Skill{
		Slug:          "doc-global-agent",
		Name:          "Doc Global Agent",
		Namespace:     models.SkillNamespaceDoc,
		Category:      models.SkillCategoryGeneration,
		TargetType:    models.SkillTargetDocument,
		ExecutionMode: models.SkillModeFreeform,
		AllowedTools:  "[]",
		Steps:         "[]",
		Config:        "{}",
		OutputFormat:  models.SkillOutputReport,
		Visibility:    models.SkillVisibilitySystem,
		Status:        models.SkillStatusActive,
	}
	if err := db.Create(&skill).Error; err != nil {
		t.Fatalf("seed skill: %v", err)
	}

	sessionID, err := engine.RunSkillGlobal(context.Background(), userID, &skill, `{"goal":"写一份文档","output_language":"zh"}`, nil)
	if err != nil {
		t.Fatalf("RunSkillGlobal: %v", err)
	}

	session, err := store.GetSession(sessionID)
	if err != nil {
		t.Fatalf("GetSession: %v", err)
	}
	if session.ProjectID != nil {
		t.Fatalf("project_id = %v, want nil", session.ProjectID)
	}
	if session.UserID != userID {
		t.Fatalf("user_id = %s, want %s", session.UserID, userID)
	}
	if session.SkillID == nil || *session.SkillID != skill.ID {
		t.Fatalf("skill_id = %v, want %s", session.SkillID, skill.ID)
	}
	if session.Strategy != skill.Slug {
		t.Fatalf("strategy = %q, want %q", session.Strategy, skill.Slug)
	}
}

func TestParsePlannerResponse(t *testing.T) {
	tests := []struct {
		name    string
		input   string
		wantErr bool
		done    bool
		tool    string
	}{
		{
			name:  "normal action",
			input: `{"done":false,"tool_name":"list_packages","tool_args":"{\"project_id\":\"abc\"}","reasoning":"first step"}`,
			done:  false,
			tool:  "list_packages",
		},
		{
			name:  "done",
			input: `{"done":true,"reasoning":"all done"}`,
			done:  true,
		},
		{
			name:  "markdown wrapped",
			input: "```json\n{\"done\":true,\"reasoning\":\"done\"}\n```",
			done:  true,
		},
		{
			name:    "garbage",
			input:   "not json at all",
			wantErr: true,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			action, err := parsePlannerResponse(tt.input)
			if tt.wantErr {
				if err == nil {
					t.Fatal("expected error")
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if action.Done != tt.done {
				t.Errorf("done: got %v, want %v", action.Done, tt.done)
			}
			if action.ToolName != tt.tool {
				t.Errorf("tool: got %q, want %q", action.ToolName, tt.tool)
			}
		})
	}
}

func TestStrategyArgsTemplate(t *testing.T) {
	// Builtin strategies now live in the `skills` table; this test exercises
	// only the {{project_id}} substitution, so a hand-built Strategy suffices.
	s := &Strategy{
		Name: "architecture_review",
		Steps: []StrategyStep{
			{ToolName: "list_packages", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "get_complexity_report", ArgsTemplate: `{"project_id":"{{project_id}}","min_complexity":10}`},
		},
	}
	projectID := "test-project-123"
	for _, step := range s.Steps {
		args := step.ArgsTemplate
		args = replaceProjectID(args, projectID)
		var parsed map[string]any
		if err := json.Unmarshal([]byte(args), &parsed); err != nil {
			t.Errorf("step %q args template is not valid JSON after substitution: %v", step.ToolName, err)
		}
		if pid, ok := parsed["project_id"].(string); !ok || pid != projectID {
			t.Errorf("step %q: project_id = %v, want %q", step.ToolName, parsed["project_id"], projectID)
		}
	}
}

func replaceProjectID(template, projectID string) string {
	return replaceAll(template, "{{project_id}}", projectID)
}

func replaceAll(s, old, new string) string {
	for {
		idx := indexOf(s, old)
		if idx < 0 {
			return s
		}
		s = s[:idx] + new + s[idx+len(old):]
	}
}

func indexOf(s, substr string) int {
	for i := 0; i <= len(s)-len(substr); i++ {
		if s[i:i+len(substr)] == substr {
			return i
		}
	}
	return -1
}
