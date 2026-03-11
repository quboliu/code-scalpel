package generation

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// DeepSeekClient calls the DeepSeek Chat Completions API.
type DeepSeekClient struct {
	baseURL     string
	apiKey      string
	maxTokens   int
	temperature float64
	httpClient  *http.Client
}

// NewDeepSeekClient creates a DeepSeek client when credentials are present.
func NewDeepSeekClient(cfg config.GenerationConfig) *DeepSeekClient {
	if !cfg.HasDeepSeekCredentials() {
		return nil
	}

	timeout := cfg.DeepSeekTimeout
	if timeout <= 0 {
		timeout = 90 * time.Second
	}

	return &DeepSeekClient{
		baseURL:     strings.TrimRight(cfg.DeepSeekBaseURL, "/"),
		apiKey:      strings.TrimSpace(cfg.DeepSeekAPIKey),
		maxTokens:   cfg.DeepSeekMaxTokens,
		temperature: cfg.DeepSeekTemperature,
		httpClient: &http.Client{
			Timeout: timeout,
		},
	}
}

// Name returns the provider name.
func (c *DeepSeekClient) Name() string {
	return "deepseek"
}

// Available reports whether the client has enough configuration to execute.
func (c *DeepSeekClient) Available() bool {
	return c != nil && strings.TrimSpace(c.apiKey) != ""
}

// Complete executes one non-streaming DeepSeek chat completion.
func (c *DeepSeekClient) Complete(ctx context.Context, req CompletionRequest) (*CompletionResult, error) {
	if !c.Available() {
		return nil, fmt.Errorf("deepseek client is not configured")
	}

	payload := deepSeekChatRequest{
		Model: req.Model,
		Messages: []deepSeekMessage{
			{Role: "system", Content: req.SystemPrompt},
			{Role: "user", Content: req.UserPrompt},
		},
		Stream:      false,
		MaxTokens:   c.maxTokens,
		Temperature: c.temperature,
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/chat/completions", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Authorization", "Bearer "+c.apiKey)
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := c.httpClient.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	responseBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("deepseek chat completion failed: status=%d body=%s", resp.StatusCode, truncateString(string(responseBody), 500))
	}

	var parsed deepSeekChatResponse
	if err := json.Unmarshal(responseBody, &parsed); err != nil {
		return nil, err
	}
	if len(parsed.Choices) == 0 {
		return nil, fmt.Errorf("deepseek returned no choices")
	}

	content := strings.TrimSpace(parsed.Choices[0].Message.Content)
	if content == "" {
		return nil, fmt.Errorf("deepseek returned empty content")
	}

	return &CompletionResult{
		Provider:     c.Name(),
		Model:        parsed.Model,
		Content:      content,
		FinishReason: parsed.Choices[0].FinishReason,
		Meta: map[string]any{
			"id":            parsed.ID,
			"model":         parsed.Model,
			"finish_reason": parsed.Choices[0].FinishReason,
			"usage":         parsed.Usage,
		},
	}, nil
}

type deepSeekChatRequest struct {
	Model       string            `json:"model"`
	Messages    []deepSeekMessage `json:"messages"`
	Stream      bool              `json:"stream"`
	MaxTokens   int               `json:"max_tokens,omitempty"`
	Temperature float64           `json:"temperature,omitempty"`
}

type deepSeekMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type deepSeekChatResponse struct {
	ID      string           `json:"id"`
	Model   string           `json:"model"`
	Choices []deepSeekChoice `json:"choices"`
	Usage   map[string]any   `json:"usage"`
}

type deepSeekChoice struct {
	Index        int             `json:"index"`
	FinishReason string          `json:"finish_reason"`
	Message      deepSeekMessage `json:"message"`
}
