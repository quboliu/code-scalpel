package config

import (
	"os"
	"testing"
	"time"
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

func TestWorkerArtifactTimeoutDefaultsAreBounded(t *testing.T) {
	for _, key := range []string{
		"ARTIFACT_ENRICH_TIMEOUT",
		"ARTIFACT_ENRICH_MAX_CANDIDATES",
		"ARTIFACT_ENRICH_DEADLINE_HEADROOM",
		"ARTIFACT_LEXICON_TIMEOUT",
		"ARTIFACT_PROFILE_TIMEOUT",
		"ARTIFACT_DIAGRAM_TIMEOUT",
	} {
		restoreEnv(t, key)
		os.Unsetenv(key)
	}

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if cfg.Worker.ArtifactEnrichTimeout != 5*time.Minute {
		t.Fatalf("ArtifactEnrichTimeout = %s, want 5m", cfg.Worker.ArtifactEnrichTimeout)
	}
	if cfg.Worker.ArtifactEnrichMaxCandidates != 5000 {
		t.Fatalf("ArtifactEnrichMaxCandidates = %d, want 5000", cfg.Worker.ArtifactEnrichMaxCandidates)
	}
	if cfg.Worker.ArtifactEnrichDeadlineHeadroom != 15*time.Second {
		t.Fatalf("ArtifactEnrichDeadlineHeadroom = %s, want 15s", cfg.Worker.ArtifactEnrichDeadlineHeadroom)
	}
	if cfg.Worker.ArtifactLexiconTimeout != 8*time.Minute {
		t.Fatalf("ArtifactLexiconTimeout = %s, want 8m", cfg.Worker.ArtifactLexiconTimeout)
	}
	if cfg.Worker.ArtifactProfileTimeout != 8*time.Minute {
		t.Fatalf("ArtifactProfileTimeout = %s, want 8m", cfg.Worker.ArtifactProfileTimeout)
	}
	if cfg.Worker.ArtifactDiagramTimeout != 5*time.Minute {
		t.Fatalf("ArtifactDiagramTimeout = %s, want 5m", cfg.Worker.ArtifactDiagramTimeout)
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
