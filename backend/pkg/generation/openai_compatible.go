package generation

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
	"time"
)

// extractTokenUsage extracts token usage from a raw JSON map.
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

// OpenAIClientConfig configures a generic OpenAI-compatible LLM client.
type OpenAIClientConfig struct {
	Name              string // Provider identifier (e.g. "openai", "deepseek", "qwen")
	BaseURL           string // API base URL (e.g. "https://api.openai.com")
	APIKey            string
	Model             string // Default model name
	MaxTokens         int
	Temperature       float64
	Timeout           time.Duration
	ContextWindowSize int    // For ProviderRegistry metadata
	APIPath           string // Override chat completions path (default: "/v1/chat/completions")
}

// OpenAICompatibleClient calls any OpenAI-compatible Chat Completions API.
// Covers: OpenAI, DeepSeek, Qwen (DashScope), MiniMax, GLM (ZhipuAI),
// vLLM, Ollama, LocalAI, and any other OpenAI-compatible endpoint.
type OpenAICompatibleClient struct {
	name              string
	baseURL           string
	apiKey            string
	model             string
	maxTokens         int
	temperature       float64
	httpClient        *http.Client
	ContextWindowSize int
	apiPath           string // e.g. "/v1/chat/completions"
}

// NewOpenAICompatibleClient creates a generic OpenAI-compatible client.
func NewOpenAICompatibleClient(cfg OpenAIClientConfig) *OpenAICompatibleClient {
	timeout := cfg.Timeout
	if timeout <= 0 {
		timeout = 90 * time.Second
	}
	baseTransport := http.DefaultTransport.(*http.Transport).Clone()
	baseTransport.ResponseHeaderTimeout = 30 * time.Second
	baseTransport.IdleConnTimeout = 60 * time.Second
	baseTransport.DialContext = (&net.Dialer{
		Timeout:   10 * time.Second,
		KeepAlive: 30 * time.Second,
	}).DialContext
	baseTransport.TLSHandshakeTimeout = 10 * time.Second
	baseTransport.ExpectContinueTimeout = 1 * time.Second
	baseTransport.MaxIdleConns = 100
	baseTransport.MaxIdleConnsPerHost = 10
	baseTransport.ForceAttemptHTTP2 = true

	apiPath := cfg.APIPath
	if apiPath == "" {
		apiPath = "/v1/chat/completions"
	}
	name := cfg.Name
	if name == "" {
		name = "openai-compatible"
	}
	return &OpenAICompatibleClient{
		name:              name,
		baseURL:           strings.TrimRight(cfg.BaseURL, "/"),
		apiKey:            strings.TrimSpace(cfg.APIKey),
		model:             cfg.Model,
		maxTokens:         cfg.MaxTokens,
		temperature:       cfg.Temperature,
		ContextWindowSize: cfg.ContextWindowSize,
		apiPath:           apiPath,
		httpClient:        &http.Client{Timeout: timeout, Transport: baseTransport},
	}
}

func (c *OpenAICompatibleClient) Name() string    { return c.name }
func (c *OpenAICompatibleClient) Available() bool { return c != nil && c.apiKey != "" }
func (c *OpenAICompatibleClient) Model() string   { return c.model }

func (c *OpenAICompatibleClient) chatURL() string {
	return c.baseURL + c.apiPath
}

// --- Internal types (OpenAI-compatible JSON format) ---

type oaiChatRequest struct {
	Model          string            `json:"model"`
	Messages       []oaiOutMessage   `json:"messages"`
	Stream         bool              `json:"stream"`
	MaxTokens      int               `json:"max_tokens,omitempty"`
	Temperature    float64           `json:"temperature,omitempty"`
	Tools          []ToolDefinition  `json:"tools,omitempty"`
	ToolChoice     any               `json:"tool_choice,omitempty"`
	ResponseFormat *oaiMode          `json:"response_format,omitempty"`
	Thinking       *oaiMode          `json:"thinking,omitempty"`
	StreamOptions  *oaiStreamOptions `json:"stream_options,omitempty"`
}

type oaiMode struct {
	Type string `json:"type"`
}

type oaiStreamOptions struct {
	IncludeUsage bool `json:"include_usage"`
}

// oaiMessage is the inbound (response / streaming delta) message shape. Content
// is always a plain string here, so this type stays unchanged.
type oaiMessage struct {
	Role       string        `json:"role"`
	Content    *string       `json:"content,omitempty"`
	ToolCalls  []oaiToolCall `json:"tool_calls,omitempty"`
	ToolCallID string        `json:"tool_call_id,omitempty"`
	Name       string        `json:"name,omitempty"`
}

// oaiOutMessage is the outbound (request) message shape. Content is `any` so it
// can serialize either as a plain string (text-only — byte-identical to the
// previous *string form) or as a content-parts array for vision messages.
type oaiOutMessage struct {
	Role       string        `json:"role"`
	Content    any           `json:"content,omitempty"`
	ToolCalls  []oaiToolCall `json:"tool_calls,omitempty"`
	ToolCallID string        `json:"tool_call_id,omitempty"`
	Name       string        `json:"name,omitempty"`
}

// oaiContentPart is one element of a multimodal content array.
type oaiContentPart struct {
	Type     string       `json:"type"` // "text" | "image_url"
	Text     string       `json:"text,omitempty"`
	ImageURL *oaiImageURL `json:"image_url,omitempty"`
}

type oaiImageURL struct {
	URL string `json:"url"` // data URI: data:<media_type>;base64,<data>
}

type oaiToolCall struct {
	Index    int       `json:"index,omitempty"`
	ID       string    `json:"id,omitempty"`
	Type     string    `json:"type,omitempty"`
	Function oaiFnCall `json:"function"`
}

type oaiFnCall struct {
	Name      string `json:"name"`
	Arguments string `json:"arguments"`
}

type oaiChatResponse struct {
	ID      string         `json:"id"`
	Model   string         `json:"model"`
	Choices []oaiChoice    `json:"choices"`
	Usage   map[string]any `json:"usage"`
}

type oaiChoice struct {
	Index        int        `json:"index"`
	FinishReason string     `json:"finish_reason"`
	Message      oaiMessage `json:"message"`
	Delta        oaiMessage `json:"delta"`
}

// --- CompletionProvider ---

func (c *OpenAICompatibleClient) Complete(ctx context.Context, req CompletionRequest) (*CompletionResult, error) {
	if !c.Available() {
		return nil, fmt.Errorf("%s client is not configured", c.name)
	}

	msgs := buildOAIMessages(req)
	maxTokens := req.MaxTokens
	if maxTokens <= 0 {
		maxTokens = c.maxTokens
	}
	temperature := c.temperature
	if req.Temperature > 0 {
		temperature = req.Temperature
	}
	payload := oaiChatRequest{
		Model:       req.Model,
		Messages:    msgs,
		Stream:      false,
		MaxTokens:   maxTokens,
		Temperature: temperature,
	}

	// DeepSeek reasoning shares the output budget. Structured extraction needs
	// the final JSON body even when the per-section budget is small.
	if req.JSONObject && c.name == "deepseek" {
		payload.ResponseFormat = &oaiMode{Type: "json_object"}
		payload.Thinking = &oaiMode{Type: "disabled"}
	}

	parsed, err := c.doChat(ctx, payload)
	if err != nil {
		return nil, err
	}
	if len(parsed.Choices) == 0 {
		return nil, fmt.Errorf("%s returned no choices", c.name)
	}

	if payload.ResponseFormat != nil {
		choice := parsed.Choices[0]
		if choice.Message.Content == nil || strings.TrimSpace(*choice.Message.Content) == "" || choice.FinishReason == "length" {
			if choice.FinishReason == "length" && payload.MaxTokens > 0 && payload.MaxTokens < 8192 {
				payload.MaxTokens = min(2*payload.MaxTokens, 8192)
			}
			payload.Messages = append(payload.Messages, oaiOutMessage{Role: "user", Content: "Return one complete JSON object matching the requested schema. Keep field values concise."})
			parsed, err = c.doChat(ctx, payload)
			if err != nil {
				return nil, err
			}
			if len(parsed.Choices) == 0 || parsed.Choices[0].FinishReason == "length" {
				return nil, fmt.Errorf("%s did not return a complete JSON object", c.name)
			}
		}
	}
	msgContent := parsed.Choices[0].Message.Content
	if msgContent == nil || strings.TrimSpace(*msgContent) == "" {
		return nil, fmt.Errorf("%s returned empty content", c.name)
	}

	return &CompletionResult{
		Provider:     c.name,
		Model:        parsed.Model,
		Content:      strings.TrimSpace(*msgContent),
		FinishReason: parsed.Choices[0].FinishReason,
		Usage:        extractTokenUsage(parsed.Usage),
		Meta: map[string]any{
			"id":            parsed.ID,
			"model":         parsed.Model,
			"finish_reason": parsed.Choices[0].FinishReason,
		},
	}, nil
}

// --- StreamingProvider ---

func (c *OpenAICompatibleClient) CompleteStream(ctx context.Context, req CompletionRequest, callback StreamCallback) error {
	if !c.Available() {
		return fmt.Errorf("%s client is not configured", c.name)
	}

	msgs := buildOAIMessages(req)
	payload := oaiChatRequest{
		Model:       req.Model,
		Messages:    msgs,
		Stream:      true,
		MaxTokens:   c.maxTokens,
		Temperature: c.temperature,
	}

	return c.doStreamSimple(ctx, payload, callback)
}

// --- FunctionCallingProvider ---

func (c *OpenAICompatibleClient) CompleteChat(ctx context.Context, req ChatCompletionRequest) (*ChatCompletionResult, error) {
	if !c.Available() {
		return nil, fmt.Errorf("%s client is not configured", c.name)
	}

	msgs := chatMsgsToOAI(req.Messages)
	maxTokens := req.MaxTokens
	if maxTokens <= 0 {
		maxTokens = c.maxTokens
	}
	temperature := req.Temperature
	if temperature <= 0 {
		temperature = c.temperature
	}

	payload := oaiChatRequest{
		Model:       req.Model,
		Messages:    msgs,
		Stream:      false,
		MaxTokens:   maxTokens,
		Temperature: temperature,
		Tools:       req.Tools,
		ToolChoice:  req.ToolChoice,
	}

	parsed, err := c.doChat(ctx, payload)
	if err != nil {
		return nil, err
	}
	if len(parsed.Choices) == 0 {
		return nil, fmt.Errorf("%s returned no choices", c.name)
	}

	choice := parsed.Choices[0]
	return &ChatCompletionResult{
		Message:      oaiMsgToChatMsg(choice.Message),
		FinishReason: choice.FinishReason,
		Usage:        extractTokenUsage(parsed.Usage),
	}, nil
}

// --- StreamingFunctionCallingProvider ---

func (c *OpenAICompatibleClient) CompleteChatStream(ctx context.Context, req ChatCompletionRequest, cb ChatStreamCallback) (*ChatCompletionResult, error) {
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

func (c *OpenAICompatibleClient) CompleteChatStreamEvents(ctx context.Context, req ChatCompletionRequest) (<-chan ChatStreamEvent, error) {
	if !c.Available() {
		return nil, fmt.Errorf("%s client is not configured", c.name)
	}

	msgs := chatMsgsToOAI(req.Messages)
	maxTokens := req.MaxTokens
	if maxTokens <= 0 {
		maxTokens = c.maxTokens
	}
	temperature := req.Temperature
	if temperature <= 0 {
		temperature = c.temperature
	}

	payload := oaiChatRequest{
		Model:         req.Model,
		Messages:      msgs,
		Stream:        true,
		MaxTokens:     maxTokens,
		Temperature:   temperature,
		Tools:         req.Tools,
		ToolChoice:    req.ToolChoice,
		StreamOptions: &oaiStreamOptions{IncludeUsage: true},
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	resp, err := c.doChatRequest(ctx, body, true)
	if err != nil {
		return nil, err
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		responseBody, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		return nil, fmt.Errorf("%s streaming failed: status=%d body=%s", c.name, resp.StatusCode, truncateString(string(responseBody), 500))
	}

	ch := make(chan ChatStreamEvent, 32)
	go func() {
		defer close(ch)
		defer resp.Body.Close()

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
					line := strings.TrimSpace(string(buf[:lineEnd]))
					buf = buf[lineEnd+1:]

					if !strings.HasPrefix(line, "data: ") {
						continue
					}
					data := strings.TrimPrefix(line, "data: ")
					if data == "[DONE]" {
						return
					}

					var chunk oaiChatResponse
					if err := json.Unmarshal([]byte(data), &chunk); err != nil {
						continue
					}

					if len(chunk.Choices) > 0 {
						delta := chunk.Choices[0].Delta

						if delta.Content != nil && *delta.Content != "" {
							ch <- ChatStreamEvent{Type: "text_delta", Text: *delta.Content}
						}

						for _, tc := range delta.ToolCalls {
							idx := tc.Index
							if !startedTools[idx] {
								startedTools[idx] = true
								ch <- ChatStreamEvent{
									Type: "tool_use_start", ToolCallIndex: idx,
									ToolCallID: tc.ID, ToolName: tc.Function.Name,
								}
							}
							if tc.Function.Arguments != "" {
								ch <- ChatStreamEvent{
									Type: "tool_use_delta", ToolCallIndex: idx,
									Arguments: tc.Function.Arguments,
								}
							}
						}

						if chunk.Choices[0].FinishReason != "" {
							for idx := range startedTools {
								ch <- ChatStreamEvent{Type: "tool_use_end", ToolCallIndex: idx}
							}
							ch <- ChatStreamEvent{
								Type: "finish", FinishReason: chunk.Choices[0].FinishReason,
								Usage: extractTokenUsage(chunk.Usage),
							}
						}
					}

					// Some providers send usage in a separate chunk
					if chunk.Usage != nil && len(chunk.Choices) == 0 {
						ch <- ChatStreamEvent{Type: "finish", Usage: extractTokenUsage(chunk.Usage)}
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

func (c *OpenAICompatibleClient) setHeaders(req *http.Request, stream bool) {
	req.Header.Set("Authorization", "Bearer "+c.apiKey)
	req.Header.Set("Content-Type", "application/json")
	if stream {
		req.Header.Set("Accept", "text/event-stream")
	}
}

// doChatRequest 向 chat completions 端点发 POST，并对 transient 网络错误/5xx 重试。
func (c *OpenAICompatibleClient) doChatRequest(ctx context.Context, body []byte, stream bool) (*http.Response, error) {
	return doHTTPWithRetry(ctx, c.httpClient, c.name, func() (*http.Request, error) {
		httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, c.chatURL(), bytes.NewReader(body))
		if err != nil {
			return nil, err
		}
		c.setHeaders(httpReq, stream)
		return httpReq, nil
	})
}

func (c *OpenAICompatibleClient) doChat(ctx context.Context, payload oaiChatRequest) (*oaiChatResponse, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	resp, err := c.doChatRequest(ctx, body, false)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	responseBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("%s chat completion failed: status=%d body=%s", c.name, resp.StatusCode, truncateString(string(responseBody), 500))
	}

	var parsed oaiChatResponse
	if err := json.Unmarshal(responseBody, &parsed); err != nil {
		return nil, err
	}
	return &parsed, nil
}

func (c *OpenAICompatibleClient) doStreamSimple(ctx context.Context, payload oaiChatRequest, callback StreamCallback) error {
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}

	resp, err := c.doChatRequest(ctx, body, true)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		responseBody, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("%s streaming failed: status=%d body=%s", c.name, resp.StatusCode, truncateString(string(responseBody), 500))
	}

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
				if data == "[DONE]" {
					callback("", true)
					return nil
				}

				var chunk oaiChatResponse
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
		if readErr != nil {
			if readErr == io.EOF {
				callback("", true)
				return nil
			}
			return readErr
		}
	}
}

func buildOAIMessages(req CompletionRequest) []oaiOutMessage {
	msgs := make([]oaiOutMessage, 0, 2+len(req.History))
	msgs = append(msgs, oaiOutMessage{Role: "system", Content: req.SystemPrompt})
	for _, h := range req.History {
		msgs = append(msgs, oaiOutMessage{Role: h.Role, Content: h.Content})
	}
	msgs = append(msgs, oaiOutMessage{Role: "user", Content: req.UserPrompt})
	return msgs
}

func chatMsgsToOAI(msgs []ChatMessage) []oaiOutMessage {
	result := make([]oaiOutMessage, 0, len(msgs))
	for _, m := range msgs {
		om := oaiOutMessage{
			Role:       m.Role,
			ToolCallID: m.ToolCallID,
			Name:       m.Name,
		}
		switch {
		case len(m.Images) > 0:
			// Vision message → content-parts array. Leaving the existing
			// text-only branch below untouched keeps non-image requests
			// byte-identical to before.
			parts := make([]oaiContentPart, 0, len(m.Images)+1)
			if m.Content != nil && *m.Content != "" {
				parts = append(parts, oaiContentPart{Type: "text", Text: *m.Content})
			}
			for _, img := range m.Images {
				parts = append(parts, oaiContentPart{
					Type:     "image_url",
					ImageURL: &oaiImageURL{URL: img.DataURI()},
				})
			}
			om.Content = parts
		case m.Content != nil:
			// Plain string content (omitempty + interface(nil) keep nil content
			// fields omitted exactly as the previous *string form did).
			om.Content = *m.Content
		}
		if len(m.ToolCalls) > 0 {
			om.ToolCalls = make([]oaiToolCall, len(m.ToolCalls))
			for i, tc := range m.ToolCalls {
				om.ToolCalls[i] = oaiToolCall{
					ID: tc.ID, Type: tc.Type,
					Function: oaiFnCall{Name: tc.Function.Name, Arguments: tc.Function.Arguments},
				}
			}
		}
		result = append(result, om)
	}
	return result
}

func oaiMsgToChatMsg(om oaiMessage) ChatMessage {
	cm := ChatMessage{Role: om.Role, Content: om.Content}
	if len(om.ToolCalls) > 0 {
		cm.ToolCalls = make([]ToolCall, len(om.ToolCalls))
		for i, tc := range om.ToolCalls {
			cm.ToolCalls[i] = ToolCall{
				ID: tc.ID, Type: tc.Type,
				Function: FunctionCall{Name: tc.Function.Name, Arguments: tc.Function.Arguments},
			}
		}
	}
	return cm
}

// --- Preset factory functions ---

// NewOpenAIClient creates a client for OpenAI's API.
func NewOpenAIClient(cfg OpenAIClientConfig) *OpenAICompatibleClient {
	cfg.Name = "openai"
	if cfg.BaseURL == "" {
		cfg.BaseURL = "https://api.openai.com"
	}
	return NewOpenAICompatibleClient(cfg)
}

// NewQwenClient creates a client for Alibaba's Qwen (DashScope compatible mode).
func NewQwenClient(cfg OpenAIClientConfig) *OpenAICompatibleClient {
	cfg.Name = "qwen"
	if cfg.BaseURL == "" {
		cfg.BaseURL = "https://dashscope.aliyuncs.com/compatible-mode"
	}
	return NewOpenAICompatibleClient(cfg)
}

// NewMiniMaxClient creates a client for MiniMax's API.
func NewMiniMaxClient(cfg OpenAIClientConfig) *OpenAICompatibleClient {
	cfg.Name = "minimax"
	if cfg.BaseURL == "" {
		cfg.BaseURL = "https://api.minimax.chat"
	}
	return NewOpenAICompatibleClient(cfg)
}

// NewGLMClient creates a client for ZhipuAI's GLM API.
func NewGLMClient(cfg OpenAIClientConfig) *OpenAICompatibleClient {
	cfg.Name = "glm"
	if cfg.BaseURL == "" {
		cfg.BaseURL = "https://open.bigmodel.cn/api/paas"
	}
	if cfg.APIPath == "" {
		cfg.APIPath = "/v4/chat/completions"
	}
	return NewOpenAICompatibleClient(cfg)
}
