//go:build integration && linux

package sandbox

import (
	"context"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	analyzerbootstrap "github.com/quboliu/code-scalpel/backend/pkg/analyzer/bootstrap"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"github.com/quboliu/code-scalpel/backend/tests/testutil"
)

func TestCrossModeIRCountsMatch(t *testing.T) {
	testutil.RequireTestStack(t)
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	flags := analyzer.EngineFlags{}
	registry := analyzerbootstrap.BuildRegistry(flags, logger)
	inprocess := NewInProcessRunner(registry, logger)
	subprocess := NewSubprocessRunner(config.SandboxConfig{
		Mode:              ModeSubprocess,
		AnalyzeRunnerPath: buildAnalyzeRunner(t),
		AnalysisTimeout:   30 * time.Second,
		CPUTimeLimit:      30,
		MemoryLimit:       1024 << 20,
		FileLimit:         512,
	}, logger)

	for _, fixture := range []struct {
		language string
		files    map[string]string
	}{
		{
			language: analyzer.LanguageGo,
			files: map[string]string{
				"go.mod":  "module example.com/demo\n\ngo 1.25\n",
				"main.go": "package main\n\nfunc helper() {}\nfunc main() { helper() }\n",
			},
		},
		{
			language: analyzer.LanguageJava,
			files: map[string]string{
				"src/main/java/demo/Main.java": "package demo; class Main { void helper() {} void run() { helper(); } }\n",
			},
		},
		{
			language: analyzer.LanguageRust,
			files: map[string]string{
				"src/lib.rs": "pub fn helper() {}\npub fn run() { helper(); }\n",
			},
		},
		{
			language: analyzer.LanguagePython,
			files: map[string]string{
				"main.py": "def helper():\n    pass\n\ndef run():\n    helper()\n",
			},
		},
	} {
		t.Run(fixture.language, func(t *testing.T) {
			root := writeFixture(t, fixture.files)
			req := AnalysisRequest{Language: fixture.language, RootDir: root, EngineFlags: flags}
			inResult, err := inprocess.Run(context.Background(), req)
			if err != nil {
				t.Fatalf("inprocess Run() error = %v", err)
			}
			subResult, err := subprocess.Run(context.Background(), req)
			if err != nil {
				t.Fatalf("subprocess Run() error = %v", err)
			}
			if got, want := countIR(subResult), countIR(inResult); !sameCounts(got, want) {
				t.Fatalf("IR counts mismatch\nsubprocess=%v\ninprocess=%v", got, want)
			}
		})
	}
}

func writeFixture(t *testing.T, files map[string]string) string {
	t.Helper()
	root := t.TempDir()
	for name, content := range files {
		path := filepath.Join(root, name)
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatalf("mkdir fixture: %v", err)
		}
		if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
			t.Fatalf("write fixture: %v", err)
		}
	}
	return root
}

func countIR(result *irv1.AnalysisResult) map[string]int {
	counts := make(map[string]int)
	for _, node := range result.GetNodes() {
		counts["node:"+node.GetType().String()]++
	}
	for _, edge := range result.GetEdges() {
		counts["edge:"+edge.GetType().String()]++
	}
	return counts
}

func sameCounts(a, b map[string]int) bool {
	if len(a) != len(b) {
		return false
	}
	for key, av := range a {
		if b[key] != av {
			return false
		}
	}
	return true
}
