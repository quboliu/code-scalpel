package api

import (
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

func TestBuildProviderRegistryEmptyConfig(t *testing.T) {
	got := buildProviderRegistry(config.GenerationConfig{})

	if got.registry == nil {
		t.Fatal("expected registry to be initialized")
	}
	if got.registry.Len() != 0 {
		t.Fatalf("expected no registered providers, got %d", got.registry.Len())
	}
	if got.firstLLMProvider != nil {
		t.Fatalf("expected nil first LLM provider, got %s", got.firstLLMProvider.Name())
	}
}

func TestBuildProviderRegistryRegistersProvidersAndBindings(t *testing.T) {
	got := buildProviderRegistry(config.GenerationConfig{
		DeepSeekAPIKey:      "deepseek-test-key",
		DeepSeekBaseURL:     "https://api.deepseek.test",
		DeepSeekMaxTokens:   4000,
		DeepSeekTemperature: 0.2,
		OpenAIAPIKey:        "openai-test-key",
		OpenAIModel:         "gpt-test",
		OpenAIBaseURL:       "https://api.openai.test",
		ClaudeAPIKey:        "claude-test-key",
		ClaudeModel:         "claude-test",
		ClaudeBaseURL:       "https://api.anthropic.test",
		LoopProvider:        "openai",
		SynthesizerProvider: "claude",
		EvaluatorProvider:   "missing-provider",
	})

	if got.registry.Len() != 3 {
		t.Fatalf("expected 3 registered providers, got %d", got.registry.Len())
	}
	if got.firstLLMProvider == nil || got.firstLLMProvider.Name() != "deepseek" {
		t.Fatalf("expected first LLM provider deepseek, got %q", providerName(got.firstLLMProvider))
	}
	if got.registry.Default() != "deepseek" {
		t.Fatalf("expected default provider deepseek, got %q", got.registry.Default())
	}

	deepseek, err := got.registry.Get("deepseek")
	if err != nil {
		t.Fatalf("expected deepseek provider: %v", err)
	}
	if deepseek.Model != "deepseek-chat" {
		t.Fatalf("expected empty DeepSeek default model to fall back to deepseek-chat, got %q", deepseek.Model)
	}
	if deepseek.ContextWindowSize != 128_000 {
		t.Fatalf("expected DeepSeek context window 128000, got %d", deepseek.ContextWindowSize)
	}

	loopProvider, err := got.registry.ForComponent(agent.ComponentLoop)
	if err != nil {
		t.Fatalf("expected loop provider: %v", err)
	}
	if loopProvider.Name != "openai" {
		t.Fatalf("expected loop bound to openai, got %q", loopProvider.Name)
	}

	synthProvider, err := got.registry.ForComponent(agent.ComponentSynthesizer)
	if err != nil {
		t.Fatalf("expected synthesizer provider: %v", err)
	}
	if synthProvider.Name != "claude" {
		t.Fatalf("expected synthesizer bound to claude, got %q", synthProvider.Name)
	}

	evalProvider, err := got.registry.ForComponent(agent.ComponentEvaluator)
	if err != nil {
		t.Fatalf("expected evaluator fallback provider: %v", err)
	}
	if evalProvider.Name != "deepseek" {
		t.Fatalf("expected invalid evaluator binding to fall back to deepseek, got %q", evalProvider.Name)
	}
}

func TestBuildProviderRegistryRegistersCustomProvider(t *testing.T) {
	got := buildProviderRegistry(config.GenerationConfig{
		CustomLLMAPIKey:  "custom-test-key",
		CustomLLMModel:   "local-model",
		CustomLLMBaseURL: "http://localhost:11434/v1",
		CustomLLMCtxSize: 64_000,
	})

	if got.registry.Len() != 1 {
		t.Fatalf("expected 1 registered provider, got %d", got.registry.Len())
	}
	if got.firstLLMProvider == nil || got.firstLLMProvider.Name() != "custom" {
		t.Fatalf("expected first LLM provider custom, got %q", providerName(got.firstLLMProvider))
	}

	entry, err := got.registry.Get("custom")
	if err != nil {
		t.Fatalf("expected custom provider: %v", err)
	}
	if entry.Model != "local-model" {
		t.Fatalf("expected custom model local-model, got %q", entry.Model)
	}
	if entry.ContextWindowSize != 64_000 {
		t.Fatalf("expected custom context window 64000, got %d", entry.ContextWindowSize)
	}
}

func providerName(provider interface{ Name() string }) string {
	if provider == nil {
		return "<nil>"
	}
	return provider.Name()
}
