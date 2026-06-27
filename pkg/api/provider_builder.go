package api

import (
	"context"
	"log/slog"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
)

type providerRegistryBuild struct {
	registry         *agent.ProviderRegistry
	firstLLMProvider generationruntime.CompletionProvider
}

func buildProviderRegistry(cfg config.GenerationConfig, runtimeStore ...*runtimeconfig.Store) providerRegistryBuild {
	providerRegistry := agent.NewProviderRegistry()

	var firstLLMProvider generationruntime.CompletionProvider

	if len(runtimeStore) > 0 && runtimeStore[0] != nil {
		snap, err := runtimeStore[0].Effective(context.Background())
		if err != nil {
			slog.Warn("failed to load runtime provider config", "error", err)
		} else {
			dynamicProvider := runtimeconfig.NewDynamicCompletionProvider(runtimeStore[0])
			firstLLMProvider = dynamicProvider
			registerLLMProvider(providerRegistry, agent.ProviderEntry{
				Name:              "configured",
				Provider:          agentLLMAdapter{dynamicProvider},
				Model:             snap.Generation.Model,
				ContextWindowSize: snap.Generation.ContextWindowSize,
				Priority:          100,
			})
		}
	}

	// Register DeepSeek (backward-compatible with DEEPSEEK_* env vars).
	if cfg.HasDeepSeekCredentials() {
		dsClient := generationruntime.NewDeepSeekClient(cfg)
		if dsClient != nil && dsClient.Available() {
			if firstLLMProvider == nil {
				firstLLMProvider = dsClient
			}
			llmModel := cfg.DefaultModel
			if llmModel == "" {
				llmModel = "deepseek-chat"
			}
			registerLLMProvider(providerRegistry, agent.ProviderEntry{
				Name: "deepseek", Provider: agentLLMAdapter{dsClient},
				Model: llmModel, ContextWindowSize: 128_000,
			})
		}
	}

	if key := cfg.OpenAIAPIKey; key != "" {
		c := generationruntime.NewOpenAIClient(generationruntime.OpenAIClientConfig{
			APIKey: key, Model: cfg.OpenAIModel,
			BaseURL:   cfg.OpenAIBaseURL,
			MaxTokens: 4096, Temperature: 0.2, ContextWindowSize: 128_000,
		})
		if c.Available() {
			if firstLLMProvider == nil {
				firstLLMProvider = c
			}
			registerLLMProvider(providerRegistry, agent.ProviderEntry{
				Name: "openai", Provider: agentLLMAdapter{c},
				Model: cfg.OpenAIModel, ContextWindowSize: 128_000,
			})
		}
	}

	if key := cfg.ClaudeAPIKey; key != "" {
		c := generationruntime.NewAnthropicClient(generationruntime.AnthropicClientConfig{
			APIKey: key, Model: cfg.ClaudeModel,
			BaseURL:   cfg.ClaudeBaseURL,
			MaxTokens: 4096, Temperature: 0.2, ContextWindowSize: 200_000,
		})
		if c.Available() {
			if firstLLMProvider == nil {
				firstLLMProvider = c
			}
			registerLLMProvider(providerRegistry, agent.ProviderEntry{
				Name: "claude", Provider: agentLLMAdapter{c},
				Model: cfg.ClaudeModel, ContextWindowSize: 200_000,
			})
		}
	}

	if key := cfg.QwenAPIKey; key != "" {
		c := generationruntime.NewQwenClient(generationruntime.OpenAIClientConfig{
			APIKey: key, Model: cfg.QwenModel,
			BaseURL:   cfg.QwenBaseURL,
			MaxTokens: 4096, Temperature: 0.2, ContextWindowSize: 128_000,
		})
		if c.Available() {
			if firstLLMProvider == nil {
				firstLLMProvider = c
			}
			registerLLMProvider(providerRegistry, agent.ProviderEntry{
				Name: "qwen", Provider: agentLLMAdapter{c},
				Model: cfg.QwenModel, ContextWindowSize: 128_000,
			})
		}
	}

	if key := cfg.MiniMaxAPIKey; key != "" {
		c := generationruntime.NewMiniMaxClient(generationruntime.OpenAIClientConfig{
			APIKey: key, Model: cfg.MiniMaxModel,
			BaseURL:   cfg.MiniMaxBaseURL,
			MaxTokens: 4096, Temperature: 0.2, ContextWindowSize: 128_000,
		})
		if c.Available() {
			if firstLLMProvider == nil {
				firstLLMProvider = c
			}
			registerLLMProvider(providerRegistry, agent.ProviderEntry{
				Name: "minimax", Provider: agentLLMAdapter{c},
				Model: cfg.MiniMaxModel, ContextWindowSize: 128_000,
			})
		}
	}

	if key := cfg.GLMAPIKey; key != "" {
		c := generationruntime.NewGLMClient(generationruntime.OpenAIClientConfig{
			APIKey: key, Model: cfg.GLMModel,
			BaseURL:   cfg.GLMBaseURL,
			MaxTokens: 4096, Temperature: 0.2, ContextWindowSize: 128_000,
		})
		if c.Available() {
			if firstLLMProvider == nil {
				firstLLMProvider = c
			}
			registerLLMProvider(providerRegistry, agent.ProviderEntry{
				Name: "glm", Provider: agentLLMAdapter{c},
				Model: cfg.GLMModel, ContextWindowSize: 128_000,
			})
		}
	}

	if url := cfg.CustomLLMBaseURL; url != "" {
		name := cfg.CustomLLMName
		if name == "" {
			name = "custom"
		}
		c := generationruntime.NewOpenAICompatibleClient(generationruntime.OpenAIClientConfig{
			Name: name, APIKey: cfg.CustomLLMAPIKey,
			Model: cfg.CustomLLMModel, BaseURL: url,
			MaxTokens: 4096, Temperature: 0.2,
			ContextWindowSize: cfg.CustomLLMCtxSize,
		})
		if c.Available() {
			if firstLLMProvider == nil {
				firstLLMProvider = c
			}
			registerLLMProvider(providerRegistry, agent.ProviderEntry{
				Name: name, Provider: agentLLMAdapter{c},
				Model:             cfg.CustomLLMModel,
				ContextWindowSize: cfg.CustomLLMCtxSize,
			})
		}
	}

	for _, comp := range agent.AllComponents {
		if p, _ := cfg.ComponentBinding(comp); p != "" {
			_ = providerRegistry.SetBinding(comp, p)
		}
	}

	return providerRegistryBuild{
		registry:         providerRegistry,
		firstLLMProvider: firstLLMProvider,
	}
}

func registerLLMProvider(reg *agent.ProviderRegistry, entry agent.ProviderEntry) {
	if err := reg.Register(entry); err != nil {
		slog.Error("LLM provider 注册被拒绝", "provider", entry.Name, "error", err)
	}
}
