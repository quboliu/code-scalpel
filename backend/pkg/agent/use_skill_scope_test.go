package agent

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

type scopeCaptureChatLLM struct {
	mockLLM
	responses []ChatCompletionResult
	toolNames [][]string
	callCount int
}

func (m *scopeCaptureChatLLM) ChatComplete(_ context.Context, req ChatCompletionRequest) (*ChatCompletionResult, error) {
	m.toolNames = append(m.toolNames, toolDefinitionNames(req.Tools))
	idx := m.callCount
	if idx >= len(m.responses) {
		idx = len(m.responses) - 1
	}
	m.callCount++
	resp := m.responses[idx]
	return &resp, nil
}

func (m *scopeCaptureChatLLM) SupportsToolUse() bool { return true }

type scopeMutatingUseSkillTool struct{}

func (t *scopeMutatingUseSkillTool) Name() string                  { return useSkillToolName }
func (t *scopeMutatingUseSkillTool) Description() string           { return "scope mutating use_skill" }
func (t *scopeMutatingUseSkillTool) Parameters() []ToolParam       { return nil }
func (t *scopeMutatingUseSkillTool) IsReadOnly() bool              { return true }
func (t *scopeMutatingUseSkillTool) IsConcurrencySafe() bool       { return false }
func (t *scopeMutatingUseSkillTool) Category() ToolCategory        { return ToolCategoryPlatform }
func (t *scopeMutatingUseSkillTool) Validate(map[string]any) error { return nil }
func (t *scopeMutatingUseSkillTool) Execute(ctx context.Context, _ map[string]any) (any, error) {
	ApplyUseSkillToolScope(ctx, "narrow-skill", []string{"list_packages", listSkillsToolName, useSkillToolName})
	return map[string]string{"slug": "narrow-skill"}, nil
}

type scopeTestTool struct {
	name string
}

func (t *scopeTestTool) Name() string                  { return t.name }
func (t *scopeTestTool) Description() string           { return "scope test tool" }
func (t *scopeTestTool) Parameters() []ToolParam       { return nil }
func (t *scopeTestTool) IsReadOnly() bool              { return true }
func (t *scopeTestTool) IsConcurrencySafe() bool       { return true }
func (t *scopeTestTool) Category() ToolCategory        { return ToolCategoryGraph }
func (t *scopeTestTool) Validate(map[string]any) error { return nil }
func (t *scopeTestTool) Execute(context.Context, map[string]any) (any, error) {
	return map[string]string{"tool": t.name}, nil
}

func TestLiveToolScope_NoUseSkillKeepsInitialTools(t *testing.T) {
	registry := newScopeTestRegistry("list_packages", "detect_circular_deps", "get_coupling_report", listSkillsToolName, useSkillToolName)
	initial := registry.Filter([]string{"list_packages", "detect_circular_deps", listSkillsToolName, useSkillToolName})
	scope := newLiveToolScope(uuid.New(), initial)

	assertToolNames(t, scope.activeRegistry().Names(), []string{"list_packages", "detect_circular_deps", listSkillsToolName, useSkillToolName})
	if !scope.allows("get_coupling_report") {
		t.Fatal("dispatch allow check must stay disabled before use_skill")
	}
}

func TestLiveToolScope_UseSkillIntersectsAllowedTools(t *testing.T) {
	registry := newScopeTestRegistry("list_packages", "detect_circular_deps", listSkillsToolName, useSkillToolName)
	scope := newLiveToolScope(uuid.New(), registry)
	ctx := withLiveToolScope(context.Background(), scope)

	ApplyUseSkillToolScope(ctx, "architecture-review", []string{"list_packages", listSkillsToolName, useSkillToolName})

	assertToolNames(t, scope.activeRegistry().Names(), []string{"list_packages", listSkillsToolName, useSkillToolName})
	if scope.allows("detect_circular_deps") {
		t.Fatal("removed tool should be denied after use_skill narrowing")
	}
}

func TestLiveToolScope_UseSkillRetainsControlToolsFromOldSet(t *testing.T) {
	registry := newScopeTestRegistry("list_packages", "detect_circular_deps", listSkillsToolName, useSkillToolName)
	scope := newLiveToolScope(uuid.New(), registry)
	ctx := withLiveToolScope(context.Background(), scope)

	ApplyUseSkillToolScope(ctx, "omits-control-tools", []string{"list_packages"})

	assertToolNames(t, scope.activeRegistry().Names(), []string{"list_packages", listSkillsToolName, useSkillToolName})
}

func TestLiveToolScope_UseSkillDoesNotExpandWithToolOutsideOldSet(t *testing.T) {
	registry := newScopeTestRegistry("list_packages", "get_coupling_report", listSkillsToolName, useSkillToolName)
	initial := registry.Filter([]string{"list_packages", listSkillsToolName, useSkillToolName})
	scope := newLiveToolScope(uuid.New(), initial)
	ctx := withLiveToolScope(context.Background(), scope)

	ApplyUseSkillToolScope(ctx, "expansion-attempt", []string{"list_packages", "get_coupling_report", listSkillsToolName, useSkillToolName})

	assertToolNames(t, scope.activeRegistry().Names(), []string{"list_packages", listSkillsToolName, useSkillToolName})
	if scope.allows("get_coupling_report") {
		t.Fatal("tool outside the old effective set must not be added")
	}

	loop := &AgentLoop{
		registry:   registry,
		dispatcher: NewToolDispatcher(registry),
		executor:   &mockExecutor{results: map[string]string{}},
	}
	if _, _, err := loop.dispatchTool(ctx, "get_coupling_report", `{}`); err == nil || !strings.Contains(err.Error(), "not allowed after use_skill scope narrowing") {
		t.Fatalf("dispatch should reject expanded tool, got err=%v", err)
	}
}

func TestLiveToolScope_UseSkillWildcardNoop(t *testing.T) {
	registry := newScopeTestRegistry("list_packages", "detect_circular_deps", listSkillsToolName, useSkillToolName)
	initial := registry.Filter([]string{"list_packages", listSkillsToolName, useSkillToolName})
	scope := newLiveToolScope(uuid.New(), initial)
	ctx := withLiveToolScope(context.Background(), scope)

	ApplyUseSkillToolScope(ctx, "wide-skill", []string{"*"})

	assertToolNames(t, scope.activeRegistry().Names(), []string{"list_packages", listSkillsToolName, useSkillToolName})
	if scope.allows("detect_circular_deps") {
		t.Fatal("wildcard no-op must not expand beyond the old effective set")
	}
}

func TestAgentLoop_NativeUseSkillNarrowsSubsequentToolDefinitions(t *testing.T) {
	llm := &scopeCaptureChatLLM{
		mockLLM: mockLLM{responses: []string{"fallback"}},
		responses: []ChatCompletionResult{
			{
				Content: []ContentBlock{
					{Type: "tool_use", ToolUseID: "tu_use_skill", ToolName: useSkillToolName, Input: json.RawMessage(`{"slug":"narrow-skill"}`)},
				},
				StopReason: StopReasonToolUse,
			},
			{
				Content:    []ContentBlock{{Type: "text", Text: "done"}},
				StopReason: StopReasonEndTurn,
			},
		},
	}

	registry := NewToolRegistry()
	registry.MustRegister(&scopeTestTool{name: "list_packages"})
	registry.MustRegister(&scopeTestTool{name: "detect_circular_deps"})
	registry.MustRegister(&scopeTestTool{name: listSkillsToolName})
	registry.MustRegister(&scopeMutatingUseSkillTool{})

	store := newTestSessionStore(t)
	session := createTestSession(t, store)
	_ = store.SetRunning(session.ID)
	loop := NewAgentLoop(
		llm,
		"test-model",
		registry,
		&mockExecutor{results: map[string]string{}},
		store,
		newBroadcaster(),
		NewContextManager(0),
		config.AgentConfig{MaxSteps: 4, StepTimeout: 5 * time.Second, MaxTimeout: 30 * time.Second},
	)

	loop.runNativeLoop(context.Background(), &batchProducer{l: loop}, session.ID, session.ProjectID.String(), "use a skill", nil)

	if len(llm.toolNames) != 2 {
		t.Fatalf("LLM calls = %d, want 2", len(llm.toolNames))
	}
	assertToolNames(t, llm.toolNames[0], []string{"list_packages", "detect_circular_deps", listSkillsToolName, useSkillToolName})
	assertToolNames(t, llm.toolNames[1], []string{"list_packages", listSkillsToolName, useSkillToolName})
}

func newScopeTestRegistry(names ...string) *ToolRegistry {
	registry := NewToolRegistry()
	for _, name := range names {
		registry.MustRegister(&scopeTestTool{name: name})
	}
	return registry
}

func assertToolNames(t *testing.T, got, want []string) {
	t.Helper()
	if len(got) != len(want) {
		t.Fatalf("tool names = %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("tool names = %v, want %v", got, want)
		}
	}
}

func toolDefinitionNames(defs []ToolDefinition) []string {
	names := make([]string, len(defs))
	for i, def := range defs {
		names[i] = def.Name
	}
	return names
}
