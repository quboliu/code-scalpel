package agent

import (
	"context"
	"encoding/json"
	"testing"
)

// mockLLM is a test double for CompletionProvider.
type mockLLM struct {
	responses []string
	callCount int
}

func (m *mockLLM) Name() string      { return "mock" }
func (m *mockLLM) Available() bool    { return true }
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

func TestGetStrategy(t *testing.T) {
	for _, name := range ListStrategies() {
		s, err := GetStrategy(name)
		if err != nil {
			t.Fatalf("GetStrategy(%q) error: %v", name, err)
		}
		if s.Name != name {
			t.Errorf("strategy name mismatch: got %q, want %q", s.Name, name)
		}
		if len(s.Steps) == 0 {
			t.Errorf("strategy %q has no steps", name)
		}
	}

	_, err := GetStrategy("nonexistent")
	if err == nil {
		t.Error("expected error for unknown strategy")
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
	s, _ := GetStrategy("architecture_review")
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
