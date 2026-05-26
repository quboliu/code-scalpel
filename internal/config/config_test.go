package config

import (
	"os"
	"testing"
)

func TestWorkerIncrementalEnabledDefaultFalse(t *testing.T) {
	restoreEnv(t, "CS_INCREMENTAL_ENABLED")
	os.Unsetenv("CS_INCREMENTAL_ENABLED")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if cfg.Worker.IncrementalEnabled {
		t.Fatal("Worker.IncrementalEnabled = true, want default false")
	}
}

func TestWorkerIncrementalEnabledEnvTrue(t *testing.T) {
	t.Setenv("CS_INCREMENTAL_ENABLED", "true")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if !cfg.Worker.IncrementalEnabled {
		t.Fatal("Worker.IncrementalEnabled = false, want true")
	}
}

func restoreEnv(t *testing.T, key string) {
	t.Helper()
	old, ok := os.LookupEnv(key)
	t.Cleanup(func() {
		if ok {
			os.Setenv(key, old)
			return
		}
		os.Unsetenv(key)
	})
}
