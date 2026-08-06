//go:build integration

package javasoot

import (
	"os"
	"testing"
)

func TestSootUpFatJarIntegration(t *testing.T) {
	jarPath := os.Getenv("SOOTUP_WORKER_JAR")
	sourcePath := os.Getenv("SOOTUP_WORKER_SOURCE")
	if jarPath == "" || sourcePath == "" {
		t.Skip("SOOTUP_WORKER_JAR and SOOTUP_WORKER_SOURCE are required")
	}

	result, err := New(SootUpConfig{JarPath: jarPath}).Analyze(t.Context(), sourcePath)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if result.GetLanguage() != "java" {
		t.Fatalf("Language = %q, want java", result.GetLanguage())
	}
	if len(result.GetNodes()) == 0 {
		t.Fatal("expected non-empty nodes")
	}
}
