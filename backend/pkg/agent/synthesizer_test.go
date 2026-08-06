package agent

import (
	"context"
	"strings"
	"testing"
)

type captureCompletionProvider struct {
	request CompletionRequest
}

func (p *captureCompletionProvider) Name() string { return "capture" }

func (p *captureCompletionProvider) Available() bool { return true }

func (p *captureCompletionProvider) Complete(_ context.Context, req CompletionRequest) (*CompletionResult, error) {
	p.request = req
	return &CompletionResult{Content: "# Project Profile\n\nBody"}, nil
}

func TestSynthesizeAddsEnglishLanguageRequirement(t *testing.T) {
	provider := &captureCompletionProvider{}
	synthesizer := NewSynthesizer(provider, "test-model")

	_, err := synthesizer.Synthesize(
		context.Background(),
		"Generate profile-card.en.md",
		[]stepRecord{{Number: 1, ToolName: "list_packages", Status: "success", Output: `{"packages":[]}`}},
		"Only output Markdown.",
		SynthesizeOptions{OutputLanguage: "en"},
	)
	if err != nil {
		t.Fatalf("Synthesize returned error: %v", err)
	}

	if !strings.Contains(provider.request.SystemPrompt, "Use English for all prose") {
		t.Fatalf("expected English language requirement in system prompt, got %q", provider.request.SystemPrompt)
	}
	if strings.Contains(provider.request.SystemPrompt, "使用中文输出") {
		t.Fatalf("system prompt still contains Chinese-only requirement: %q", provider.request.SystemPrompt)
	}
}

func TestSynthesizeDefaultsToChineseLanguageRequirement(t *testing.T) {
	provider := &captureCompletionProvider{}
	synthesizer := NewSynthesizer(provider, "test-model")

	_, err := synthesizer.Synthesize(
		context.Background(),
		"Generate profile-card.md",
		[]stepRecord{{Number: 1, ToolName: "list_packages", Status: "success", Output: `{"packages":[]}`}},
		"Only output Markdown.",
	)
	if err != nil {
		t.Fatalf("Synthesize returned error: %v", err)
	}

	if !strings.Contains(provider.request.SystemPrompt, "使用中文输出") {
		t.Fatalf("expected Chinese default language requirement, got %q", provider.request.SystemPrompt)
	}
}
