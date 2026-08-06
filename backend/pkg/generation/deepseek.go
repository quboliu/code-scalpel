package generation

import (
	"context"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// DeepSeekClient is a thin wrapper over OpenAICompatibleClient
// configured for the DeepSeek API. Retained for backward compatibility.
type DeepSeekClient struct {
	*OpenAICompatibleClient
}

// NewDeepSeekClient creates a DeepSeek client when credentials are present.
func NewDeepSeekClient(cfg config.GenerationConfig) *DeepSeekClient {
	if !cfg.HasDeepSeekCredentials() {
		return nil
	}
	inner := NewOpenAICompatibleClient(OpenAIClientConfig{
		Name:              "deepseek",
		BaseURL:           cfg.DeepSeekBaseURL,
		APIKey:            strings.TrimSpace(cfg.DeepSeekAPIKey),
		Model:             cfg.DefaultModel,
		MaxTokens:         cfg.DeepSeekMaxTokens,
		Temperature:       cfg.DeepSeekTemperature,
		Timeout:           cfg.DeepSeekTimeout,
		ContextWindowSize: 128_000,
	})
	return &DeepSeekClient{OpenAICompatibleClient: inner}
}

// Name overrides to return "deepseek" for backward compatibility.
func (c *DeepSeekClient) Name() string { return "deepseek" }

// Available delegates to inner, with nil check for backward compatibility.
func (c *DeepSeekClient) Available() bool {
	return c != nil && c.OpenAICompatibleClient != nil && c.OpenAICompatibleClient.Available()
}

// Complete delegates to the inner OpenAI-compatible client.
func (c *DeepSeekClient) Complete(ctx context.Context, req CompletionRequest) (*CompletionResult, error) {
	return c.OpenAICompatibleClient.Complete(ctx, req)
}

// CompleteStream delegates to the inner OpenAI-compatible client.
func (c *DeepSeekClient) CompleteStream(ctx context.Context, req CompletionRequest, cb StreamCallback) error {
	return c.OpenAICompatibleClient.CompleteStream(ctx, req, cb)
}

// CompleteChat delegates to the inner OpenAI-compatible client.
func (c *DeepSeekClient) CompleteChat(ctx context.Context, req ChatCompletionRequest) (*ChatCompletionResult, error) {
	return c.OpenAICompatibleClient.CompleteChat(ctx, req)
}

// CompleteChatStream delegates to the inner OpenAI-compatible client.
func (c *DeepSeekClient) CompleteChatStream(ctx context.Context, req ChatCompletionRequest, cb ChatStreamCallback) (*ChatCompletionResult, error) {
	return c.OpenAICompatibleClient.CompleteChatStream(ctx, req, cb)
}

// CompleteChatStreamEvents delegates to the inner OpenAI-compatible client.
func (c *DeepSeekClient) CompleteChatStreamEvents(ctx context.Context, req ChatCompletionRequest) (<-chan ChatStreamEvent, error) {
	return c.OpenAICompatibleClient.CompleteChatStreamEvents(ctx, req)
}
