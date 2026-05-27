//go:build integration

package joern

import (
	"os"
	"testing"
)

func TestJoernIntegration(t *testing.T) {
	sourcePath := os.Getenv("JOERN_WORKER_SOURCE")
	language := os.Getenv("JOERN_WORKER_LANGUAGE")
	if sourcePath == "" || language == "" {
		t.Skip("JOERN_WORKER_SOURCE and JOERN_WORKER_LANGUAGE are required")
	}

	result, err := MustNew(language, DefaultConfig()).Analyze(t.Context(), sourcePath)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if result.GetLanguage() != language {
		t.Fatalf("Language = %q, want %q", result.GetLanguage(), language)
	}
	if len(result.GetNodes()) == 0 {
		t.Fatal("expected non-empty nodes")
	}
}
