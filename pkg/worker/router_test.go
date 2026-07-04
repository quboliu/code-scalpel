package worker

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	analyzerpkg "github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	"github.com/quboliu/code-scalpel/backend/pkg/sandbox"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

type routerTestAnalyzer struct {
	language string
}

func (a routerTestAnalyzer) Language() string {
	return a.language
}

func (a routerTestAnalyzer) Analyze(context.Context, string) (*irv1.AnalysisResult, error) {
	return &irv1.AnalysisResult{Language: a.language}, nil
}

func (a routerTestAnalyzer) SupportedExtensions() []string {
	return nil
}

func TestAnalyzerForJobResolvesEngineFlags(t *testing.T) {
	registry := analyzerpkg.NewRegistry()
	registry.Register(routerTestAnalyzer{language: analyzerpkg.LanguageJava})
	registry.Register(routerTestAnalyzer{language: analyzerpkg.LanguageRust})
	registry.Register(routerTestAnalyzer{language: analyzerpkg.LanguageTypescript})
	registry.Register(routerTestAnalyzer{language: analyzerpkg.LanguageJavascript})
	registry.Register(routerTestAnalyzer{language: "java-jdt"})
	registry.Register(routerTestAnalyzer{language: "java-sootup"})
	registry.Register(routerTestAnalyzer{language: "rust-analyzer"})
	registry.Register(routerTestAnalyzer{language: "joern-rust"})
	registry.Register(routerTestAnalyzer{language: "typescript-tsc"})

	tests := []struct {
		name             string
		baselineLanguage string
		flags            analyzerpkg.EngineFlags
		jobType          models.JobType
		wantLanguage     string
	}{
		{
			name:             "java engine on resolves java-jdt analyzer",
			baselineLanguage: analyzerpkg.LanguageJava,
			flags:            analyzerpkg.EngineFlags{JavaEngine: true},
			wantLanguage:     "java-jdt",
		},
		{
			name:             "java soot engine resolves java-sootup analyzer before java-jdt",
			baselineLanguage: analyzerpkg.LanguageJava,
			flags:            analyzerpkg.EngineFlags{JavaEngine: true, JavaEngineSoot: true},
			wantLanguage:     "java-sootup",
		},
		{
			name:             "java engine off resolves treesitter java analyzer",
			baselineLanguage: analyzerpkg.LanguageJava,
			flags:            analyzerpkg.EngineFlags{JavaEngine: false},
			wantLanguage:     analyzerpkg.LanguageJava,
		},
		{
			name:             "rust engine on resolves rust-analyzer",
			baselineLanguage: analyzerpkg.LanguageRust,
			flags:            analyzerpkg.EngineFlags{RustEngine: true},
			wantLanguage:     "rust-analyzer",
		},
		{
			name:             "rust engine off resolves treesitter rust analyzer",
			baselineLanguage: analyzerpkg.LanguageRust,
			flags:            analyzerpkg.EngineFlags{RustEngine: false},
			wantLanguage:     analyzerpkg.LanguageRust,
		},
		{
			name:             "baseline code analysis disables joern even when worker has joern enabled",
			baselineLanguage: analyzerpkg.LanguageRust,
			flags:            analyzerpkg.EngineFlags{JoernEngine: true},
			jobType:          models.JobTypeCodeAnalysis,
			wantLanguage:     analyzerpkg.LanguageRust,
		},
		{
			name:             "deep enrichment uses joern analyzer",
			baselineLanguage: analyzerpkg.LanguageRust,
			flags:            analyzerpkg.EngineFlags{JoernEngine: true},
			jobType:          models.JobTypeCodeAnalysisDeepEnrich,
			wantLanguage:     "joern-rust",
		},
		{
			name:             "typescript engine on resolves tsc analyzer",
			baselineLanguage: analyzerpkg.LanguageTypescript,
			flags:            analyzerpkg.EngineFlags{TypescriptEngine: true},
			wantLanguage:     "typescript-tsc",
		},
		{
			name:             "javascript engine on resolves tsc analyzer",
			baselineLanguage: analyzerpkg.LanguageJavascript,
			flags:            analyzerpkg.EngineFlags{TypescriptEngine: true},
			wantLanguage:     "typescript-tsc",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			w := &Worker{
				analyzer:    routerTestAnalyzer{language: tt.baselineLanguage},
				engineFlags: tt.flags,
				registry:    registry,
				language:    tt.baselineLanguage,
			}
			job := &models.Job{Language: tt.baselineLanguage, JobType: models.JobTypeCodeAnalysis}
			if tt.jobType != "" {
				job.JobType = tt.jobType
			}

			got := w.analyzerForJob(job)
			if got == nil {
				t.Fatal("analyzerForJob() = nil")
			}
			languageAnalyzer, ok := got.(interface{ Language() string })
			if !ok {
				t.Fatalf("analyzerForJob() does not expose Language()")
			}
			if languageAnalyzer.Language() != tt.wantLanguage {
				t.Fatalf("analyzerForJob().Language() = %q, want %q", languageAnalyzer.Language(), tt.wantLanguage)
			}
		})
	}
}

func TestRunAnalyzerForRunUsesResolvedAnalyzer(t *testing.T) {
	registry := analyzerpkg.NewRegistry()
	registry.Register(routerTestAnalyzer{language: analyzerpkg.LanguageJava})
	registry.Register(routerTestAnalyzer{language: "java-sootup"})

	w := &Worker{
		analyzer:    routerTestAnalyzer{language: analyzerpkg.LanguageJava},
		engineFlags: analyzerpkg.EngineFlags{JavaEngineSoot: true},
		registry:    registry,
		language:    analyzerpkg.LanguageJava,
		sandbox:     &sandbox.NoopSandbox{},
	}

	got, _, err := w.runAnalyzerForRun(context.Background(), t.TempDir(), &models.Job{Language: analyzerpkg.LanguageJava, JobType: models.JobTypeCodeAnalysis})
	if err != nil {
		t.Fatalf("runAnalyzerForRun returned error: %v", err)
	}
	if got.GetLanguage() != "java-sootup" {
		t.Fatalf("runAnalyzerForRun language = %q, want resolved java-sootup", got.GetLanguage())
	}
}
