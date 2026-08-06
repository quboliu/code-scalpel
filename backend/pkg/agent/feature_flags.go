package agent

import (
	"encoding/json"
	"log/slog"
	"os"
	"sync"
)

// Well-known feature flag keys.
const (
	FlagAutoCompactEnabled   = "auto_compact_enabled"
	FlagMicroCompactEnabled  = "micro_compact_enabled"
	FlagStreamingEnabled     = "streaming_enabled"
	FlagToolResultMaxChars   = "tool_result_max_chars"
	FlagMaxParallelTools     = "max_parallel_tools"
	FlagThinkingMode         = "thinking_mode"
	FlagDeferredToolsEnabled = "deferred_tools_enabled"
)

// FeatureFlags provides runtime-configurable feature switches.
// Flags are loaded from a JSON file and can be hot-reloaded.
type FeatureFlags struct {
	mu    sync.RWMutex
	flags map[string]any
}

// NewFeatureFlags creates a flag store with defaults.
func NewFeatureFlags() *FeatureFlags {
	ff := &FeatureFlags{
		flags: map[string]any{
			FlagAutoCompactEnabled:   true,
			FlagMicroCompactEnabled:  true,
			FlagStreamingEnabled:     true,
			FlagDeferredToolsEnabled: false,
			FlagThinkingMode:         "adaptive",
		},
	}
	return ff
}

// LoadFromFile merges flags from a JSON file. Missing file is not an error.
func (f *FeatureFlags) LoadFromFile(path string) error {
	data, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	var loaded map[string]any
	if err := json.Unmarshal(data, &loaded); err != nil {
		return err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	for k, v := range loaded {
		f.flags[k] = v
	}
	slog.Info("agent: feature flags loaded", "path", path, "count", len(loaded))
	return nil
}

// Reload re-reads the flag file (for hot-reload via management API).
func (f *FeatureFlags) Reload(path string) error {
	return f.LoadFromFile(path)
}

// GetBool returns a boolean flag value, or defaultVal if not set or wrong type.
func (f *FeatureFlags) GetBool(key string, defaultVal bool) bool {
	f.mu.RLock()
	defer f.mu.RUnlock()
	if v, ok := f.flags[key].(bool); ok {
		return v
	}
	return defaultVal
}

// GetInt returns an integer flag value, or defaultVal if not set or wrong type.
func (f *FeatureFlags) GetInt(key string, defaultVal int) int {
	f.mu.RLock()
	defer f.mu.RUnlock()
	// JSON numbers unmarshal as float64
	if v, ok := f.flags[key].(float64); ok {
		return int(v)
	}
	if v, ok := f.flags[key].(int); ok {
		return v
	}
	return defaultVal
}

// GetString returns a string flag value, or defaultVal if not set.
func (f *FeatureFlags) GetString(key string, defaultVal string) string {
	f.mu.RLock()
	defer f.mu.RUnlock()
	if v, ok := f.flags[key].(string); ok {
		return v
	}
	return defaultVal
}

// Set updates a flag value at runtime.
func (f *FeatureFlags) Set(key string, value any) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.flags[key] = value
}

// All returns a copy of all flags.
func (f *FeatureFlags) All() map[string]any {
	f.mu.RLock()
	defer f.mu.RUnlock()
	copy := make(map[string]any, len(f.flags))
	for k, v := range f.flags {
		copy[k] = v
	}
	return copy
}
