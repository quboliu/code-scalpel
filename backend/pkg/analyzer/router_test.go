package analyzer

import (
	"context"
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

type fakeAnalyzer struct {
	language string
}

func (a fakeAnalyzer) Language() string {
	return a.language
}

func (a fakeAnalyzer) Analyze(context.Context, string) (*irv1.AnalysisResult, error) {
	return &irv1.AnalysisResult{Language: a.language}, nil
}

func (a fakeAnalyzer) SupportedExtensions() []string {
	return nil
}

func TestResolve(t *testing.T) {
	registry := NewRegistry()
	registry.Register(fakeAnalyzer{language: LanguageJava})
	registry.Register(fakeAnalyzer{language: LanguageRust})
	registry.Register(fakeAnalyzer{language: LanguageTypescript})
	registry.Register(fakeAnalyzer{language: LanguageJavascript})
	registry.Register(fakeAnalyzer{language: "java-jdt"})
	registry.Register(fakeAnalyzer{language: "java-sootup"})
	registry.Register(fakeAnalyzer{language: "rust-analyzer"})
	registry.Register(fakeAnalyzer{language: "typescript-tsc"})

	tests := []struct {
		name        string
		projectLang string
		flags       EngineFlags
		want        string
	}{
		{"java engine off", LanguageJava, EngineFlags{}, LanguageJava},
		{"java engine on", LanguageJava, EngineFlags{JavaEngine: true}, "java-jdt"},
		{"java soot engine wins over jdt", LanguageJava, EngineFlags{JavaEngine: true, JavaEngineSoot: true}, "java-sootup"},
		{"rust engine off", LanguageRust, EngineFlags{}, LanguageRust},
		{"rust engine on", LanguageRust, EngineFlags{RustEngine: true}, "rust-analyzer"},
		{"typescript engine off", LanguageTypescript, EngineFlags{}, LanguageTypescript},
		{"typescript engine on", LanguageTypescript, EngineFlags{TypescriptEngine: true}, "typescript-tsc"},
		{"javascript engine on", LanguageJavascript, EngineFlags{TypescriptEngine: true}, "typescript-tsc"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := Resolve(registry, tt.projectLang, tt.flags)
			if got == nil {
				t.Fatal("Resolve() = nil")
			}
			if got.Language() != tt.want {
				t.Fatalf("Resolve().Language() = %q, want %q", got.Language(), tt.want)
			}
		})
	}
}

func TestResolveFallsBackWhenEngineAnalyzerMissing(t *testing.T) {
	registry := NewRegistry()
	registry.Register(fakeAnalyzer{language: LanguageJava})

	got := Resolve(registry, LanguageJava, EngineFlags{JavaEngine: true, JavaEngineSoot: true})
	if got == nil {
		t.Fatal("Resolve() = nil")
	}
	if got.Language() != LanguageJava {
		t.Fatalf("Resolve().Language() = %q, want %q", got.Language(), LanguageJava)
	}
}

func TestResolveEngineOnlyTypeScriptAnalyzer(t *testing.T) {
	registry := NewRegistry()
	registry.Register(fakeAnalyzer{language: "typescript-tsc"})

	got := Resolve(registry, LanguageTypescript, EngineFlags{TypescriptEngine: true})
	if got == nil {
		t.Fatal("Resolve() = nil")
	}
	if got.Language() != "typescript-tsc" {
		t.Fatalf("Resolve().Language() = %q, want typescript-tsc", got.Language())
	}
}
