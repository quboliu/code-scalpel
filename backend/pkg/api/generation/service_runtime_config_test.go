package generation

import (
	"errors"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
)

func TestResolveProviderDefaultsUsesRuntimeConfig(t *testing.T) {
	cfg := &config.Config{}
	cfg.Generation.DeepSeekAPIKey = "sk-test"
	cfg.Generation.DeepSeekBaseURL = "https://api.deepseek.com"
	cfg.Generation.DefaultModel = "deepseek-chat"

	svc := NewService(nil, config.GenerationConfig{}).
		WithRuntimeConfig(runtimeconfig.NewStore(nil, cfg))

	provider, model, err := svc.resolveProviderDefaults("", "")
	if err != nil {
		t.Fatalf("resolve provider defaults: %v", err)
	}
	if provider != "deepseek" {
		t.Fatalf("provider = %q, want deepseek", provider)
	}
	if model != "deepseek-chat" {
		t.Fatalf("model = %q, want deepseek-chat", model)
	}
}

func TestResolveProviderDefaultsKeepsRuleBasedFallback(t *testing.T) {
	cfg := &config.Config{}
	svc := NewService(nil, config.GenerationConfig{}).
		WithRuntimeConfig(runtimeconfig.NewStore(nil, cfg))

	provider, model, err := svc.resolveProviderDefaults("", "")
	if err != nil {
		t.Fatalf("resolve provider defaults: %v", err)
	}
	if provider != "rule-based" {
		t.Fatalf("provider = %q, want rule-based", provider)
	}
	if model != "deterministic-markdown-v1" {
		t.Fatalf("model = %q, want deterministic-markdown-v1", model)
	}
}

func TestResolveProviderDefaultsRejectsUnconfiguredExternalProvider(t *testing.T) {
	cfg := &config.Config{}
	cfg.Generation.DefaultProvider = "deepseek"

	svc := NewService(nil, config.GenerationConfig{}).
		WithRuntimeConfig(runtimeconfig.NewStore(nil, cfg))

	_, _, err := svc.resolveProviderDefaults("", "")
	if !errors.Is(err, ErrGenerationProviderNotConfigured) {
		t.Fatalf("err = %v, want ErrGenerationProviderNotConfigured", err)
	}
}
