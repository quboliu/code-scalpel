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

func TestWorkerEngineFlagsDefaultFalse(t *testing.T) {
	restoreEnv(t, "CS_JAVA_ENGINE")
	restoreEnv(t, "CS_RUST_ENGINE")
	restoreEnv(t, "CS_TYPESCRIPT_ENGINE")
	os.Unsetenv("CS_JAVA_ENGINE")
	os.Unsetenv("CS_RUST_ENGINE")
	os.Unsetenv("CS_TYPESCRIPT_ENGINE")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if cfg.Worker.JavaEngine {
		t.Fatal("Worker.JavaEngine = true, want default false")
	}
	if cfg.Worker.RustEngine {
		t.Fatal("Worker.RustEngine = true, want default false")
	}
	if cfg.Worker.TypescriptEngine {
		t.Fatal("Worker.TypescriptEngine = true, want default false")
	}
}

func TestWorkerEngineFlagsEnvTrue(t *testing.T) {
	t.Setenv("CS_JAVA_ENGINE", "true")
	t.Setenv("CS_RUST_ENGINE", "true")
	t.Setenv("CS_TYPESCRIPT_ENGINE", "true")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if !cfg.Worker.JavaEngine {
		t.Fatal("Worker.JavaEngine = false, want true")
	}
	if !cfg.Worker.RustEngine {
		t.Fatal("Worker.RustEngine = false, want true")
	}
	if !cfg.Worker.TypescriptEngine {
		t.Fatal("Worker.TypescriptEngine = false, want true")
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
