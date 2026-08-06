package agent

import (
	"os"
	"path/filepath"
	"testing"
)

func TestFeatureFlags_Defaults(t *testing.T) {
	ff := NewFeatureFlags()

	if !ff.GetBool(FlagAutoCompactEnabled, false) {
		t.Error("auto_compact should default to true")
	}
	if ff.GetBool("nonexistent", false) {
		t.Error("missing key should return default")
	}
	if ff.GetString(FlagThinkingMode, "") != "adaptive" {
		t.Error("thinking_mode should default to adaptive")
	}
}

func TestFeatureFlags_LoadFromFile(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "flags.json")
	os.WriteFile(path, []byte(`{
		"auto_compact_enabled": false,
		"tool_result_max_chars": 100000,
		"custom_flag": "hello"
	}`), 0644)

	ff := NewFeatureFlags()
	if err := ff.LoadFromFile(path); err != nil {
		t.Fatalf("load error: %v", err)
	}

	if ff.GetBool(FlagAutoCompactEnabled, true) {
		t.Error("auto_compact should be overridden to false")
	}
	if ff.GetInt(FlagToolResultMaxChars, 0) != 100000 {
		t.Errorf("tool_result_max_chars: got %d", ff.GetInt(FlagToolResultMaxChars, 0))
	}
	if ff.GetString("custom_flag", "") != "hello" {
		t.Error("custom_flag should be loaded")
	}
	// Defaults not overridden should persist
	if !ff.GetBool(FlagMicroCompactEnabled, false) {
		t.Error("micro_compact should still be true (not overridden)")
	}
}

func TestFeatureFlags_MissingFile(t *testing.T) {
	ff := NewFeatureFlags()
	err := ff.LoadFromFile("/nonexistent/flags.json")
	if err != nil {
		t.Errorf("missing file should not error: %v", err)
	}
}

func TestFeatureFlags_Set(t *testing.T) {
	ff := NewFeatureFlags()
	ff.Set("custom", 42)
	if ff.GetInt("custom", 0) != 42 {
		t.Error("Set should update value")
	}
}
