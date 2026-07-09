package artifact

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/diagramsets"
)

func TestMain(m *testing.M) {
	defaultMermaidSourceValidator = func(ctx context.Context, engine, source string) error {
		return nil
	}
	os.Exit(m.Run())
}

func TestGenerateValidatedMermaidAcceptsValidLLMSource(t *testing.T) {
	withMermaidValidator(t, func(ctx context.Context, engine, source string) error {
		if strings.Contains(source, "```") {
			return errors.New("fence leaked into source")
		}
		return nil
	})
	provider := &sequenceTextGenerationProvider{contents: []string{"```mermaid\nflowchart TD\n  A --> B\n```"}}

	got, err := generateValidatedMermaid(context.Background(), provider, "fake-model", sampleProjectInfo(), "analysis-1", sampleEvidence(), ArtifactParadigm{})
	if err != nil {
		t.Fatalf("generateValidatedMermaid: %v", err)
	}
	if got.ValidationMode != mermaidValidationModeLLM {
		t.Fatalf("validation mode = %q, want %q", got.ValidationMode, mermaidValidationModeLLM)
	}
	if strings.Contains(got.Source, "```") {
		t.Fatalf("source still contains fence:\n%s", got.Source)
	}
	if len(provider.requests) != 1 {
		t.Fatalf("requests = %d, want 1", len(provider.requests))
	}
}

func TestGenerateValidatedMermaidRepairsOnce(t *testing.T) {
	withMermaidValidator(t, failSourcesContaining("BAD"))
	provider := &sequenceTextGenerationProvider{contents: []string{
		"flowchart TD\n  BAD --> A",
		"flowchart TD\n  A --> B",
	}}

	got, err := generateValidatedMermaid(context.Background(), provider, "fake-model", sampleProjectInfo(), "analysis-1", sampleEvidence(), ArtifactParadigm{})
	if err != nil {
		t.Fatalf("generateValidatedMermaid: %v", err)
	}
	if got.ValidationMode != mermaidValidationModeLLMRepaired {
		t.Fatalf("validation mode = %q, want %q", got.ValidationMode, mermaidValidationModeLLMRepaired)
	}
	if len(provider.requests) != 2 {
		t.Fatalf("requests = %d, want 2", len(provider.requests))
	}
	if !strings.Contains(provider.requests[1].UserPrompt, "校验反馈") || !strings.Contains(provider.requests[1].UserPrompt, "BAD --> A") {
		t.Fatalf("repair prompt did not include validation feedback and previous source:\n%s", provider.requests[1].UserPrompt)
	}
}

func TestGenerateValidatedMermaidFallsBackToDeterministicGraph(t *testing.T) {
	withMermaidValidator(t, failSourcesContaining("BAD"))
	provider := &sequenceTextGenerationProvider{contents: []string{
		"flowchart TD\n  BAD --> A",
		"flowchart TD\n  STILL_BAD --> A",
	}}

	got, err := generateValidatedMermaid(context.Background(), provider, "fake-model", sampleProjectInfo(), "analysis-1", sampleEvidence(), ArtifactParadigm{})
	if err != nil {
		t.Fatalf("generateValidatedMermaid: %v", err)
	}
	if got.ValidationMode != mermaidValidationModeDeterministicFallback {
		t.Fatalf("validation mode = %q, want %q", got.ValidationMode, mermaidValidationModeDeterministicFallback)
	}
	if strings.Contains(got.Source, "BAD") || strings.Contains(got.Source, "```") {
		t.Fatalf("fallback source is not clean:\n%s", got.Source)
	}
}

func TestGenerateValidatedMermaidFallsBackToPlaceholderWithoutEdges(t *testing.T) {
	withMermaidValidator(t, failSourcesContaining("BAD"))
	provider := &sequenceTextGenerationProvider{contents: []string{
		"flowchart TD\n  BAD --> A",
		"flowchart TD\n  STILL_BAD --> A",
	}}

	got, err := generateValidatedMermaid(context.Background(), provider, "fake-model", sampleProjectInfo(), "analysis-1", ProjectEvidence{}, ArtifactParadigm{})
	if err != nil {
		t.Fatalf("generateValidatedMermaid: %v", err)
	}
	if got.ValidationMode != mermaidValidationModePlaceholder {
		t.Fatalf("validation mode = %q, want %q", got.ValidationMode, mermaidValidationModePlaceholder)
	}
	if !strings.Contains(got.Source, "模块视图") {
		t.Fatalf("placeholder source missing honest module-view node:\n%s", got.Source)
	}
}

func TestGenerateValidatedMermaidAcceptsWhenRenderBackendUnavailable(t *testing.T) {
	withMermaidValidator(t, func(ctx context.Context, engine, source string) error {
		return diagramsets.ErrRenderBackendUnavailable
	})
	provider := &sequenceTextGenerationProvider{contents: []string{"not a diagram"}}

	got, err := generateValidatedMermaid(context.Background(), provider, "fake-model", sampleProjectInfo(), "analysis-1", sampleEvidence(), ArtifactParadigm{})
	if err != nil {
		t.Fatalf("generateValidatedMermaid: %v", err)
	}
	if got.ValidationMode != mermaidValidationModeLLMUnvalidated {
		t.Fatalf("validation mode = %q, want %q", got.ValidationMode, mermaidValidationModeLLMUnvalidated)
	}
	if len(provider.requests) != 1 {
		t.Fatalf("requests = %d, want 1", len(provider.requests))
	}
}

func TestNormalizeMermaidSourceHardensFencesAndHeaders(t *testing.T) {
	input := "```mermaid\nflowchart TD\nflowchart TD\n  A --> B\n```\n```"
	got := normalizeMermaidSource(input, "Code Scalpel")
	want := "flowchart TD\n  A --> B"
	if got != want {
		t.Fatalf("normalized source:\n%s\nwant:\n%s", got, want)
	}
	if strings.Contains(got, "```") {
		t.Fatalf("source still contains fence:\n%s", got)
	}
}

func TestNormalizeMermaidSourceAddsHeaderAndPlaceholder(t *testing.T) {
	if got := normalizeMermaidSource("  A --> B  ", "Code Scalpel"); got != "flowchart TD\nA --> B" {
		t.Fatalf("source without header normalized to:\n%s", got)
	}
	empty := normalizeMermaidSource("", "Code Scalpel")
	if !strings.HasPrefix(empty, "flowchart TD\n") || !strings.Contains(empty, "Code Scalpel") || !strings.Contains(empty, "模块视图") {
		t.Fatalf("empty source did not become placeholder:\n%s", empty)
	}
}

func withMermaidValidator(t *testing.T, validator mermaidSourceValidatorFunc) {
	t.Helper()
	old := defaultMermaidSourceValidator
	defaultMermaidSourceValidator = validator
	t.Cleanup(func() {
		defaultMermaidSourceValidator = old
	})
}

func failSourcesContaining(needle string) mermaidSourceValidatorFunc {
	return func(ctx context.Context, engine, source string) error {
		if strings.Contains(source, needle) {
			return errors.New("parse failed")
		}
		return nil
	}
}

func sampleProjectInfo() ProjectInfo {
	return ProjectInfo{Name: "Code Scalpel", Description: "代码分析工作台", Language: "Go"}
}

type sequenceTextGenerationProvider struct {
	contents []string
	requests []TextGenerationRequest
}

func (p *sequenceTextGenerationProvider) Name() string    { return "sequence" }
func (p *sequenceTextGenerationProvider) Available() bool { return true }
func (p *sequenceTextGenerationProvider) Complete(ctx context.Context, req TextGenerationRequest) (TextGenerationResult, error) {
	p.requests = append(p.requests, req)
	if len(p.contents) == 0 {
		return TextGenerationResult{}, nil
	}
	content := p.contents[0]
	p.contents = p.contents[1:]
	return TextGenerationResult{Content: content}, nil
}
