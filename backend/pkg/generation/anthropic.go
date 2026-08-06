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
)

const anthropicAPIVersion = "2023-06-01"

// AnthropicClientConfig configures a Claude/Anthropic client.
type AnthropicClientConfig struct {
	BaseURL           string
	APIKey            string
	Model             string
	MaxTokens         int
	Temperature       float64
	Timeout           time.Duration
	ContextWindowSize int
}

// AnthropicClient calls the Anthropic Messages API.
type AnthropicClient struct {
	baseURL           string
	apiKey            string
	model             string
	maxTokens         int
	temperature       float64
	httpClient        *http.Client
	ContextWindowSize int
}

// NewAnthropicClient creates a Claude/Anthropic client.
func NewAnthropicClient(cfg AnthropicClientConfig) *AnthropicClient {
	timeout := cfg.Timeout
	if timeout <= 0 {
		timeout = 120 * time.Second
	}
	baseURL := cfg.BaseURL
	if baseURL == "" {
		baseURL = "https://api.anthropic.com"
	}
	return &AnthropicClient{
		baseURL:           strings.TrimRight(baseURL, "/"),
		apiKey:            strings.TrimSpace(cfg.APIKey),
		model:             cfg.Model,
		maxTokens:         cfg.MaxTokens,
		temperature:       cfg.Temperature,
		ContextWindowSize: cfg.ContextWindowSize,
		httpClient:        &http.Client{Timeout: timeout},
	}
}

func (c *AnthropicClient) Name() string    { return "claude" }
func (c *AnthropicClient) Available() bool { return c != nil && c.apiKey != "" }

// --- Internal types (Anthropic Messages API) ---

type anthropicRequest struct {
	Model       string             `json:"model"`
	MaxTokens   int                `json:"max_tokens"`
	System      string             `json:"system,omitempty"`
	Messages    []anthropicMessage `json:"messages"`
	Tools       []anthropicTool    `json:"tools,omitempty"`
	Stream      bool               `json:"stream,omitempty"`
	Temperature float64            `json:"temperature,omitempty"`
}

type anthropicMessage struct {
	Role    string          `json:"role"`
	Content json.RawMessage `json:"content"` // string or []ContentBlock
}

type anthropicContentBlock struct {
	Type      string                `json:"type"` // "text", "image", "tool_use", "tool_result"
	Text      string                `json:"text,omitempty"`
	Source    *anthropicImageSource `json:"source,omitempty"`      // image
	ID        string                `json:"id,omitempty"`          // tool_use
	Name      string                `json:"name,omitempty"`        // tool_use
	Input     json.RawMessage       `json:"input,omitempty"`       // tool_use
	ToolUseID string                `json:"tool_use_id,omitempty"` // tool_result
	Content   string                `json:"content,omitempty"`     // tool_result (simplified)
	IsError   bool                  `json:"is_error,omitempty"`    // tool_result
}

// anthropicImageSource is the base64 image payload for an "image" content block.
type anthropicImageSource struct {
	Type      string `json:"type"`       // "base64"
	MediaType string `json:"media_type"` // e.g. "image/png"
	Data      string `json:"data"`       // raw base64
}

type anthropicTool struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"input_schema"`
}

type anthropicResponse struct {
	ID         string                  `json:"id"`
	Type       string                  `json:"type"` // "message"
	Role       string                  `json:"role"`
	Content    []anthropicContentBlock `json:"content"`
	Model      string                  `json:"model"`
	StopReason string                  `json:"stop_reason"` // "end_turn", "tool_use", "max_tokens"
	Usage      anthropicUsage          `json:"usage"`
}

type anthropicUsage struct {
	InputTokens  int `json:"input_tokens"`
	OutputTokens int `json:"output_tokens"`
}

// --- CompletionProvider ---

func (c *AnthropicClient) Complete(ctx context.Context, req CompletionRequest) (*CompletionResult, error) {
	if !c.Available() {
		return nil, fmt.Errorf("anthropic client is not configured")
	}

	userContent, _ := json.Marshal(req.UserPrompt)
	maxTokens := req.MaxTokens
	if maxTokens <= 0 {
		maxTokens = c.maxTokens
	}
	temperature := c.temperature
	if req.Temperature > 0 {
		temperature = req.Temperature
	}
	payload := anthropicRequest{
		Model:       c.resolveModel(req.Model),
		MaxTokens:   maxTokens,
		System:      req.SystemPrompt,
		Messages:    []anthropicMessage{{Role: "user", Content: userContent}},
		Temperature: temperature,
	}

	resp, err := c.doRequest(ctx, payload)
	if err != nil {
		return nil, err
	}

	var text strings.Builder
	for i := range resp.Content {
		block := resp.Content[i]
		if block.Type == "text" {
			text.WriteString(block.Text)
		}
	}

	return &CompletionResult{
		Provider:     "claude",
		Model:        resp.Model,
		Content:      text.String(),
		FinishReason: resp.StopReason,
		Usage: TokenUsage{
			PromptTokens:     resp.Usage.InputTokens,
			CompletionTokens: resp.Usage.OutputTokens,
			TotalTokens:      resp.Usage.InputTokens + resp.Usage.OutputTokens,
		},
		Meta: map[string]any{"id": resp.ID},
	}, nil
}

// --- FunctionCallingProvider ---

func (c *AnthropicClient) CompleteChat(ctx context.Context, req ChatCompletionRequest) (*ChatCompletionResult, error) {
	if !c.Available() {
		return nil, fmt.Errorf("anthropic client is not configured")
	}

	system, msgs := c.convertMessages(req.Messages)
	tools := c.convertTools(req.Tools)

	maxTokens := req.MaxTokens
	if maxTokens <= 0 {
		maxTokens = c.maxTokens
	}
	temperature := req.Temperature
	if temperature <= 0 {
		temperature = c.temperature
	}

	payload := anthropicRequest{
		Model:       c.resolveModel(req.Model),
		MaxTokens:   maxTokens,
		System:      system,
		Messages:    msgs,
		Tools:       tools,
		Temperature: temperature,
	}

	resp, err := c.doRequest(ctx, payload)
	if err != nil {
		return nil, err
	}

	return &ChatCompletionResult{
		Message:      c.responseToChat(resp),
		FinishReason: c.mapStopReason(resp.StopReason),
		Usage: TokenUsage{
			PromptTokens:     resp.Usage.InputTokens,
			CompletionTokens: resp.Usage.OutputTokens,
			TotalTokens:      resp.Usage.InputTokens + resp.Usage.OutputTokens,
		},
	}, nil
}

func (c *AnthropicClient) CompleteChatStream(ctx context.Context, req ChatCompletionRequest, cb ChatStreamCallback) (*ChatCompletionResult, error) {
	eventCh, err := c.CompleteChatStreamEvents(ctx, req)
	if err != nil {
		return nil, err
	}

	var contentBuf strings.Builder
	toolCallMap := make(map[int]*ToolCall)
	var finishReason string
	var usage TokenUsage

	for event := range eventCh {
		switch event.Type {
		case "text_delta":
			contentBuf.WriteString(event.Text)
			cb(event.Text, nil, false)
		case "tool_use_start":
			toolCallMap[event.ToolCallIndex] = &ToolCall{
				ID: event.ToolCallID, Type: "function",
				Function: FunctionCall{Name: event.ToolName},
			}
		case "tool_use_delta":
			if tc, ok := toolCallMap[event.ToolCallIndex]; ok {
				tc.Function.Arguments += event.Arguments
			}
		case "finish":
			finishReason = event.FinishReason
			usage = event.Usage
		case "error":
			return nil, event.Error
		}
	}

	var toolCalls []ToolCall
	for i := 0; i < len(toolCallMap); i++ {
		if tc, ok := toolCallMap[i]; ok {
			toolCalls = append(toolCalls, *tc)
		}
	}
	cb("", toolCalls, true)

	content := contentBuf.String()
	resultMsg := ChatMessage{Role: "assistant", ToolCalls: toolCalls}
	if content != "" {
		resultMsg.Content = &content
	}

	return &ChatCompletionResult{
		Message: resultMsg, FinishReason: finishReason, Usage: usage,
	}, nil
}

// --- StreamingFunctionCallingProvider ---

func (c *AnthropicClient) CompleteChatStreamEvents(ctx context.Context, req ChatCompletionRequest) (<-chan ChatStreamEvent, error) {
	if !c.Available() {
		return nil, fmt.Errorf("anthropic client is not configured")
	}

	system, msgs := c.convertMessages(req.Messages)
	tools := c.convertTools(req.Tools)

	maxTokens := req.MaxTokens
	if maxTokens <= 0 {
		maxTokens = c.maxTokens
	}
	temperature := req.Temperature
	if temperature <= 0 {
		temperature = c.temperature
	}

	payload := anthropicRequest{
		Model:       c.resolveModel(req.Model),
		MaxTokens:   maxTokens,
		System:      system,
		Messages:    msgs,
		Tools:       tools,
		Temperature: temperature,
		Stream:      true,
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	resp, err := doHTTPWithRetry(ctx, c.httpClient, "anthropic streaming", func() (*http.Request, error) {
		httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost,
			c.baseURL+"/v1/messages", bytes.NewReader(body))
		if err != nil {
			return nil, err
		}
		c.setHeaders(httpReq)
		return httpReq, nil
	})
	if err != nil {
		return nil, err
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		responseBody, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		return nil, fmt.Errorf("anthropic streaming failed: status=%d body=%s",
			resp.StatusCode, truncateString(string(responseBody), 500))
	}

	ch := make(chan ChatStreamEvent, 32)
	go func() {
		defer close(ch)
		defer resp.Body.Close()

		toolIndex := -1 // track current tool_use block index

		buf := make([]byte, 0, 4096)
		readBuf := make([]byte, 1024)
		for {
			n, readErr := resp.Body.Read(readBuf)
			if n > 0 {
				buf = append(buf, readBuf[:n]...)
				for {
					lineEnd := bytes.IndexByte(buf, '\n')
					if lineEnd < 0 {
						break
					}
					line := strings.TrimSpace(string(buf[:lineEnd]))
					buf = buf[lineEnd+1:]

					if !strings.HasPrefix(line, "data: ") {
						continue
					}
					data := strings.TrimPrefix(line, "data: ")

					var event struct {
						Type         string                 `json:"type"`
						Index        int                    `json:"index"`
						ContentBlock *anthropicContentBlock `json:"content_block"`
						Delta        *anthropicContentBlock `json:"delta"`
						Message      *anthropicResponse     `json:"message"`
						Usage        *anthropicUsage        `json:"usage"`
					}
					if err := json.Unmarshal([]byte(data), &event); err != nil {
						continue
					}

					switch event.Type {
					case "content_block_start":
						if event.ContentBlock != nil {
							switch event.ContentBlock.Type {
							case "text":
								// text block started, deltas will follow
							case "tool_use":
								toolIndex++
								ch <- ChatStreamEvent{
									Type:          "tool_use_start",
									ToolCallIndex: toolIndex,
									ToolCallID:    event.ContentBlock.ID,
									ToolName:      event.ContentBlock.Name,
								}
							}
						}
					case "content_block_delta":
						if event.Delta != nil {
							switch event.Delta.Type {
							case "text_delta":
								ch <- ChatStreamEvent{Type: "text_delta", Text: event.Delta.Text}
							case "input_json_delta":
								// Anthropic sends tool input as partial JSON
								ch <- ChatStreamEvent{
									Type:          "tool_use_delta",
									ToolCallIndex: toolIndex,
									Arguments:     event.Delta.Text, // partial_json field maps to Text
								}
							}
						}
					case "content_block_stop":
						// Nothing to emit
					case "message_delta":
						if event.Delta != nil {
							stopReason := ""
							if event.Message != nil {
								stopReason = event.Message.StopReason
							}
							// Extract stop_reason from delta
							var deltaMap map[string]any
							if raw, err := json.Marshal(event); err == nil {
								_ = json.Unmarshal(raw, &deltaMap)
								if d, ok := deltaMap["delta"].(map[string]any); ok {
									if sr, ok := d["stop_reason"].(string); ok {
										stopReason = sr
									}
								}
							}

							u := TokenUsage{}
							if event.Usage != nil {
								u = TokenUsage{
									CompletionTokens: event.Usage.OutputTokens,
								}
							}
							if stopReason != "" {
								for i := 0; i <= toolIndex; i++ {
									ch <- ChatStreamEvent{Type: "tool_use_end", ToolCallIndex: i}
								}
								ch <- ChatStreamEvent{
									Type:         "finish",
									FinishReason: c.mapStopReason(stopReason),
									Usage:        u,
								}
							}
						}
					case "message_start":
						// No-op: usage is emitted on content stop/finish events.
					case "message_stop":
						// Stream complete
					}
				}
			}
			if readErr != nil {
				if readErr != io.EOF {
					ch <- ChatStreamEvent{Type: "error", Error: readErr}
				}
				return
			}
		}
	}()

	return ch, nil
}

// --- Helpers ---

func (c *AnthropicClient) setHeaders(req *http.Request) {
	req.Header.Set("x-api-key", c.apiKey)
	req.Header.Set("anthropic-version", anthropicAPIVersion)
	req.Header.Set("Content-Type", "application/json")
}

func (c *AnthropicClient) resolveModel(requested string) string {
	if requested != "" {
		return requested
	}
	if c.model != "" {
		return c.model
	}
	return "claude-sonnet-4-20250514"
}

func (c *AnthropicClient) doRequest(ctx context.Context, payload anthropicRequest) (*anthropicResponse, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	resp, err := doHTTPWithRetry(ctx, c.httpClient, "anthropic", func() (*http.Request, error) {
		httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost,
			c.baseURL+"/v1/messages", bytes.NewReader(body))
		if err != nil {
			return nil, err
		}
		c.setHeaders(httpReq)
		return httpReq, nil
	})
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	responseBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("anthropic request failed: status=%d body=%s",
			resp.StatusCode, truncateString(string(responseBody), 500))
	}

	var parsed anthropicResponse
	if err := json.Unmarshal(responseBody, &parsed); err != nil {
		return nil, err
	}
	return &parsed, nil
}

// convertMessages extracts system prompt and converts ChatMessages to Anthropic format.
func (c *AnthropicClient) convertMessages(msgs []ChatMessage) (string, []anthropicMessage) {
	var system string
	var result []anthropicMessage

	for _, m := range msgs {
		if m.Role == "system" {
			if m.Content != nil {
				system = *m.Content
			}
			continue
		}

		if m.Role == "tool" {
			// OpenAI tool result → Anthropic tool_result content block
			blocks := []anthropicContentBlock{{
				Type:      "tool_result",
				ToolUseID: m.ToolCallID,
				Content:   derefStr(m.Content),
			}}
			blockJSON, _ := json.Marshal(blocks)
			result = append(result, anthropicMessage{Role: "user", Content: blockJSON})
			continue
		}

		if m.Role == "assistant" && len(m.ToolCalls) > 0 {
			// Assistant with tool_calls → content blocks
			var blocks []anthropicContentBlock
			if m.Content != nil && *m.Content != "" {
				blocks = append(blocks, anthropicContentBlock{Type: "text", Text: *m.Content})
			}
			for _, tc := range m.ToolCalls {
				blocks = append(blocks, anthropicContentBlock{
					Type:  "tool_use",
					ID:    tc.ID,
					Name:  tc.Function.Name,
					Input: json.RawMessage(tc.Function.Arguments),
				})
			}
			blockJSON, _ := json.Marshal(blocks)
			result = append(result, anthropicMessage{Role: "assistant", Content: blockJSON})
			continue
		}

		// Multimodal message: emit text + image content blocks. Only taken when
		// the message actually carries images, so text-only messages below keep
		// serializing as a plain JSON string exactly as before.
		if len(m.Images) > 0 {
			var blocks []anthropicContentBlock
			if text := derefStr(m.Content); text != "" {
				blocks = append(blocks, anthropicContentBlock{Type: "text", Text: text})
			}
			for _, img := range m.Images {
				blocks = append(blocks, anthropicContentBlock{
					Type: "image",
					Source: &anthropicImageSource{
						Type:      "base64",
						MediaType: img.MediaType,
						Data:      img.DataBase64,
					},
				})
			}
			blockJSON, _ := json.Marshal(blocks)
			result = append(result, anthropicMessage{Role: m.Role, Content: blockJSON})
			continue
		}

		// Simple text message
		content := derefStr(m.Content)
		contentJSON, _ := json.Marshal(content)
		result = append(result, anthropicMessage{Role: m.Role, Content: contentJSON})
	}

	return system, result
}

func (c *AnthropicClient) convertTools(tools []ToolDefinition) []anthropicTool {
	if len(tools) == 0 {
		return nil
	}
	result := make([]anthropicTool, len(tools))
	for i, t := range tools {
		result[i] = anthropicTool{
			Name:        t.Function.Name,
			Description: t.Function.Description,
			InputSchema: t.Function.Parameters,
		}
	}
	return result
}

func (c *AnthropicClient) responseToChat(resp *anthropicResponse) ChatMessage {
	msg := ChatMessage{Role: "assistant"}
	var textParts []string
	var toolCalls []ToolCall

	for i := range resp.Content {
		block := resp.Content[i]
		switch block.Type {
		case "text":
			textParts = append(textParts, block.Text)
		case "tool_use":
			toolCalls = append(toolCalls, ToolCall{
				ID:   block.ID,
				Type: "function",
				Function: FunctionCall{
					Name:      block.Name,
					Arguments: string(block.Input),
				},
			})
		}
	}

	if len(textParts) > 0 {
		joined := strings.Join(textParts, "")
		msg.Content = &joined
	}
	msg.ToolCalls = toolCalls
	return msg
}

func (c *AnthropicClient) mapStopReason(reason string) string {
	switch reason {
	case "end_turn":
		return "stop"
	case "tool_use":
		return "tool_calls"
	case "max_tokens":
		return "length"
	default:
		return reason
	}
}

func derefStr(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
