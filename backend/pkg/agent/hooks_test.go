package agent

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestHookManager_LoadFromFile_NotExist(t *testing.T) {
	m := NewHookManager()
	err := m.LoadFromFile("/nonexistent/hooks.json")
	if err != nil {
		t.Errorf("missing file should not error: %v", err)
	}
	if m.HasHooks() {
		t.Error("should have no hooks")
	}
}

func TestHookManager_LoadAndRun(t *testing.T) {
	dir := t.TempDir()
	cfg := HooksConfig{
		PreToolUse: []HookConfig{
			{ToolName: "dangerous_tool", Action: HookActionDeny, Message: "blocked"},
			{ToolName: "*", Action: HookActionLog, Message: "calling {{.ToolName}}"},
		},
	}
	data, _ := json.Marshal(cfg)
	path := filepath.Join(dir, "hooks.json")
	os.WriteFile(path, data, 0644)

	m := NewHookManager()
	if err := m.LoadFromFile(path); err != nil {
		t.Fatalf("load error: %v", err)
	}
	if !m.HasHooks() {
		t.Error("should have hooks")
	}

	// Safe tool should pass
	err := m.RunHooks(HookPreToolUse, HookContext{ToolName: "list_packages"})
	if err != nil {
		t.Errorf("safe tool should not be denied: %v", err)
	}

	// Dangerous tool should be denied
	err = m.RunHooks(HookPreToolUse, HookContext{ToolName: "dangerous_tool"})
	if err == nil {
		t.Error("dangerous_tool should be denied")
	}
}

func TestHookManager_TemplateExpansion(t *testing.T) {
	result := expandHookTemplate(
		"Tool {{.ToolName}} returned {{.ResultSize}} chars in {{.Duration}}",
		HookContext{ToolName: "test", ResultSize: 42, Duration: 100},
	)
	if result != "Tool test returned 42 chars in 100ns" {
		t.Errorf("unexpected expansion: %s", result)
	}
}

func TestHookManager_EmptyRunHooks(t *testing.T) {
	m := NewHookManager()
	// No hooks configured — should be a no-op
	err := m.RunHooks(HookPreToolUse, HookContext{ToolName: "anything"})
	if err != nil {
		t.Errorf("empty hooks should not error: %v", err)
	}
}
