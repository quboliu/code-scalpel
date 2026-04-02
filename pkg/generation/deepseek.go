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

// strPtr returns a pointer to the given string.
func strPtr(s string) *string { return &s }

// buildMessages constructs the chat messages array from a CompletionRequest,
// including optional conversation history between system and user prompts.
func buildMessages(req CompletionRequest) []deepSeekMessage {
	msgs := make([]deepSeekMessage, 0, 2+len(req.History))
	msgs = append(msgs, deepSeekMessage{Role: "system", Content: strPtr(req.SystemPrompt)})
	for _, h := range req.History {
		msgs = append(msgs, deepSeekMessage{Role: h.Role, Content: strPtr(h.Content)})
	}
	msgs = append(msgs, deepSeekMessage{Role: "user", Content: strPtr(req.UserPrompt)})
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

	msgContent := parsed.Choices[0].Message.Content
	if msgContent == nil || strings.TrimSpace(*msgContent) == "" {
		return nil, fmt.Errorf("deepseek returned empty content")
	}
	content := strings.TrimSpace(*msgContent)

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
	Tools       []ToolDefinition  `json:"tools,omitempty"`
	ToolChoice  any               `json:"tool_choice,omitempty"`
}

type deepSeekMessage struct {
	Role       string             `json:"role"`
	Content    *string            `json:"content,omitempty"`
	ToolCalls  []deepSeekToolCall `json:"tool_calls,omitempty"`
	ToolCallID string             `json:"tool_call_id,omitempty"`
	Name       string             `json:"name,omitempty"`
}

type deepSeekToolCall struct {
	Index    int                `json:"index,omitempty"` // used in streaming delta; omitted in non-streaming
	ID       string             `json:"id,omitempty"`
	Type     string             `json:"type,omitempty"`
	Function deepSeekFnCall     `json:"function"`
}

type deepSeekFnCall struct {
	Name      string `json:"name"`
	Arguments string `json:"arguments"`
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
				if len(chunk.Choices) > 0 && chunk.Choices[0].Delta.Content != nil {
					content := *chunk.Choices[0].Delta.Content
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

// CompleteChat executes a non-streaming chat completion with function calling support.
// Implements generation.FunctionCallingProvider.
func (c *DeepSeekClient) CompleteChat(ctx context.Context, req ChatCompletionRequest) (*ChatCompletionResult, error) {
	if !c.Available() {
		return nil, fmt.Errorf("deepseek client is not configured")
	}

	// Convert ChatMessage to deepSeekMessage
	msgs := make([]deepSeekMessage, 0, len(req.Messages))
	for _, m := range req.Messages {
		dm := deepSeekMessage{
			Role:       m.Role,
			Content:    m.Content,
			ToolCallID: m.ToolCallID,
			Name:       m.Name,
		}
		// Convert ToolCall to deepSeekToolCall
		if len(m.ToolCalls) > 0 {
			dm.ToolCalls = make([]deepSeekToolCall, len(m.ToolCalls))
			for i, tc := range m.ToolCalls {
				dm.ToolCalls[i] = deepSeekToolCall{
					ID:   tc.ID,
					Type: tc.Type,
					Function: deepSeekFnCall{
						Name:      tc.Function.Name,
						Arguments: tc.Function.Arguments,
					},
				}
			}
		}
		msgs = append(msgs, dm)
	}

	maxTokens := req.MaxTokens
	if maxTokens <= 0 {
		maxTokens = c.maxTokens
	}
	temperature := req.Temperature
	if temperature <= 0 {
		temperature = c.temperature
	}

	payload := deepSeekChatRequest{
		Model:       req.Model,
		Messages:    msgs,
		Stream:      false,
		MaxTokens:   maxTokens,
		Temperature: temperature,
		Tools:       req.Tools,
		ToolChoice:  req.ToolChoice,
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

	choice := parsed.Choices[0]

	// Convert deepSeekMessage back to ChatMessage
	resultMsg := ChatMessage{
		Role:    choice.Message.Role,
		Content: choice.Message.Content,
	}
	if len(choice.Message.ToolCalls) > 0 {
		resultMsg.ToolCalls = make([]ToolCall, len(choice.Message.ToolCalls))
		for i, tc := range choice.Message.ToolCalls {
			resultMsg.ToolCalls[i] = ToolCall{
				ID:   tc.ID,
				Type: tc.Type,
				Function: FunctionCall{
					Name:      tc.Function.Name,
					Arguments: tc.Function.Arguments,
				},
			}
		}
	}

	usage := extractTokenUsage(parsed.Usage)

	return &ChatCompletionResult{
		Message:      resultMsg,
		FinishReason: choice.FinishReason,
		Usage:        usage,
	}, nil
}

// CompleteChatStream executes a streaming chat completion with function calling support.
// Implements generation.FunctionCallingProvider.
func (c *DeepSeekClient) CompleteChatStream(ctx context.Context, req ChatCompletionRequest, cb ChatStreamCallback) (*ChatCompletionResult, error) {
	// Use channel-based streaming internally, adapt to callback interface
	eventCh, err := c.CompleteChatStreamEvents(ctx, req)
	if err != nil {
		return nil, err
	}

	var contentBuf strings.Builder
	toolCallMap := make(map[int]*ToolCall) // index → accumulated ToolCall
	var finishReason string
	var usage TokenUsage

	for event := range eventCh {
		switch event.Type {
		case "text_delta":
			contentBuf.WriteString(event.Text)
			cb(event.Text, nil, false)
		case "tool_use_start":
			toolCallMap[event.ToolCallIndex] = &ToolCall{
				ID:   event.ToolCallID,
				Type: "function",
				Function: FunctionCall{
					Name: event.ToolName,
				},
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

	// Build accumulated tool calls
	var toolCalls []ToolCall
	for i := 0; i < len(toolCallMap); i++ {
		if tc, ok := toolCallMap[i]; ok {
			toolCalls = append(toolCalls, *tc)
		}
	}
	cb("", toolCalls, true)

	content := contentBuf.String()
	resultMsg := ChatMessage{
		Role:      "assistant",
		ToolCalls: toolCalls,
	}
	if content != "" {
		resultMsg.Content = &content
	}

	return &ChatCompletionResult{
		Message:      resultMsg,
		FinishReason: finishReason,
		Usage:        usage,
	}, nil
}

// CompleteChatStreamEvents starts a streaming chat completion and returns
// a channel of fine-grained events. Implements StreamingFunctionCallingProvider.
func (c *DeepSeekClient) CompleteChatStreamEvents(ctx context.Context, req ChatCompletionRequest) (<-chan ChatStreamEvent, error) {
	if !c.Available() {
		return nil, fmt.Errorf("deepseek client is not configured")
	}

	// Build messages (same as CompleteChat)
	msgs := make([]deepSeekMessage, 0, len(req.Messages))
	for _, m := range req.Messages {
		dm := deepSeekMessage{
			Role:       m.Role,
			Content:    m.Content,
			ToolCallID: m.ToolCallID,
			Name:       m.Name,
		}
		if len(m.ToolCalls) > 0 {
			dm.ToolCalls = make([]deepSeekToolCall, len(m.ToolCalls))
			for i, tc := range m.ToolCalls {
				dm.ToolCalls[i] = deepSeekToolCall{
					ID:   tc.ID,
					Type: tc.Type,
					Function: deepSeekFnCall{
						Name:      tc.Function.Name,
						Arguments: tc.Function.Arguments,
					},
				}
			}
		}
		msgs = append(msgs, dm)
	}

	maxTokens := req.MaxTokens
	if maxTokens <= 0 {
		maxTokens = c.maxTokens
	}
	temperature := req.Temperature
	if temperature <= 0 {
		temperature = c.temperature
	}

	payload := deepSeekChatRequest{
		Model:       req.Model,
		Messages:    msgs,
		Stream:      true,
		MaxTokens:   maxTokens,
		Temperature: temperature,
		Tools:       req.Tools,
		ToolChoice:  req.ToolChoice,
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
	httpReq.Header.Set("Accept", "text/event-stream")

	resp, err := c.httpClient.Do(httpReq)
	if err != nil {
		return nil, err
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		responseBody, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		return nil, fmt.Errorf("deepseek streaming failed: status=%d body=%s", resp.StatusCode, truncateString(string(responseBody), 500))
	}

	ch := make(chan ChatStreamEvent, 32)

	go func() {
		defer close(ch)
		defer resp.Body.Close()

		// Track which tool_calls have been started (by index)
		startedTools := make(map[int]bool)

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
					line := string(buf[:lineEnd])
					buf = buf[lineEnd+1:]

					line = strings.TrimSpace(line)
					if !strings.HasPrefix(line, "data: ") {
						continue
					}
					data := strings.TrimPrefix(line, "data: ")
					if data == "[DONE]" {
						return
					}

					var chunk deepSeekChatResponse
					if err := json.Unmarshal([]byte(data), &chunk); err != nil {
						continue
					}

					if len(chunk.Choices) > 0 {
						delta := chunk.Choices[0].Delta

						// Text content delta
						if delta.Content != nil && *delta.Content != "" {
							ch <- ChatStreamEvent{
								Type: "text_delta",
								Text: *delta.Content,
							}
						}

						// Tool calls delta
						for _, tc := range delta.ToolCalls {
							idx := tc.Index
							if !startedTools[idx] {
								// First appearance of this tool call → start event
								startedTools[idx] = true
								ch <- ChatStreamEvent{
									Type:          "tool_use_start",
									ToolCallIndex: idx,
									ToolCallID:    tc.ID,
									ToolName:      tc.Function.Name,
								}
							}
							// Arguments delta (may be empty on start chunk)
							if tc.Function.Arguments != "" {
								ch <- ChatStreamEvent{
									Type:          "tool_use_delta",
									ToolCallIndex: idx,
									Arguments:     tc.Function.Arguments,
								}
							}
						}

						// Finish reason
						if chunk.Choices[0].FinishReason != "" {
							// Emit tool_use_end for all started tools
							for idx := range startedTools {
								ch <- ChatStreamEvent{
									Type:          "tool_use_end",
									ToolCallIndex: idx,
								}
							}
							ch <- ChatStreamEvent{
								Type:         "finish",
								FinishReason: chunk.Choices[0].FinishReason,
								Usage:        extractTokenUsage(chunk.Usage),
							}
						}
					}

					// Some providers send usage in a separate chunk
					if chunk.Usage != nil && len(chunk.Choices) == 0 {
						ch <- ChatStreamEvent{
							Type:  "finish",
							Usage: extractTokenUsage(chunk.Usage),
						}
					}
				}
			}
			if readErr != nil {
				if readErr != io.EOF {
					ch <- ChatStreamEvent{
						Type:  "error",
						Error: readErr,
					}
				}
				return
			}
		}
	}()

	return ch, nil
}

