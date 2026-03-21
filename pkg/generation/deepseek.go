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

// buildMessages constructs the chat messages array from a CompletionRequest,
// including optional conversation history between system and user prompts.
func buildMessages(req CompletionRequest) []deepSeekMessage {
	msgs := make([]deepSeekMessage, 0, 2+len(req.History))
	msgs = append(msgs, deepSeekMessage{Role: "system", Content: req.SystemPrompt})
	for _, h := range req.History {
		msgs = append(msgs, deepSeekMessage{Role: h.Role, Content: h.Content})
	}
	msgs = append(msgs, deepSeekMessage{Role: "user", Content: req.UserPrompt})
	return msgs
}

// Complete executes one non-streaming DeepSeek chat completion.
func (c *DeepSeekClient) Complete(ctx context.Context, req CompletionRequest) (*CompletionResult, error) {
	if !c.Available() {
		return nil, fmt.Errorf("deepseek client is not configured")
	}

	messages := buildMessages(req)
	payload := deepSeekChatRequest{
		Model:       req.Model,
		Messages:    messages,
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

	usage := extractTokenUsage(parsed.Usage)

	return &CompletionResult{
		Provider:     c.Name(),
		Model:        parsed.Model,
		Content:      content,
		FinishReason: parsed.Choices[0].FinishReason,
		Usage:        usage,
		Meta: map[string]any{
			"id":            parsed.ID,
			"model":         parsed.Model,
			"finish_reason": parsed.Choices[0].FinishReason,
			"usage":         parsed.Usage,
		},
	}, nil
}

func extractTokenUsage(raw map[string]any) TokenUsage {
	getInt := func(key string) int {
		if v, ok := raw[key]; ok {
			switch n := v.(type) {
			case float64:
				return int(n)
			case int:
				return n
			}
		}
		return 0
	}
	return TokenUsage{
		PromptTokens:     getInt("prompt_tokens"),
		CompletionTokens: getInt("completion_tokens"),
		TotalTokens:      getInt("total_tokens"),
	}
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
	Delta        deepSeekMessage `json:"delta"`
}

// CompleteStream executes a streaming DeepSeek chat completion.
func (c *DeepSeekClient) CompleteStream(ctx context.Context, req CompletionRequest, callback StreamCallback) error {
	if !c.Available() {
		return fmt.Errorf("deepseek client is not configured")
	}

	messages := buildMessages(req)
	payload := deepSeekChatRequest{
		Model:       req.Model,
		Messages:    messages,
		Stream:      true,
		MaxTokens:   c.maxTokens,
		Temperature: c.temperature,
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/chat/completions", bytes.NewReader(body))
	if err != nil {
		return err
	}
	httpReq.Header.Set("Authorization", "Bearer "+c.apiKey)
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "text/event-stream")

	resp, err := c.httpClient.Do(httpReq)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		responseBody, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("deepseek streaming failed: status=%d body=%s", resp.StatusCode, truncateString(string(responseBody), 500))
	}

	buf := make([]byte, 0, 4096)
	readBuf := make([]byte, 1024)
	for {
		n, err := resp.Body.Read(readBuf)
		if n > 0 {
			buf = append(buf, readBuf[:n]...)
			// Process complete SSE lines
			for {
				lineEnd := bytes.IndexByte(buf, '\n')
				if lineEnd < 0 {
					break
				}
				line := string(buf[:lineEnd])
				buf = buf[lineEnd+1:]

				line = strings.TrimSpace(line)
				if !strings.HasPrefix(line, "data: ") {
					continue
				}
				data := strings.TrimPrefix(line, "data: ")
				if data == "[DONE]" {
					callback("", true)
					return nil
				}

				var chunk deepSeekChatResponse
				if err := json.Unmarshal([]byte(data), &chunk); err != nil {
					continue
				}
				if len(chunk.Choices) > 0 {
					content := chunk.Choices[0].Delta.Content
					if content != "" {
						callback(content, false)
					}
				}
			}
		}
		if err != nil {
			if err == io.EOF {
				callback("", true)
				return nil
			}
			return err
		}
	}
}
