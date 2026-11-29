package generation

import "context"

// Message represents a single message in a conversation.
type Message struct {
	Role    string `json:"role"` // "system", "user", "assistant"
	Content string `json:"content"`
}

// CompletionRequest represents one provider completion request.
type CompletionRequest struct {
	Model        string
	JSONObject   bool // Request a structured answer for extraction prompts that require a JSON object.
	SystemPrompt string
	UserPrompt   string
	History      []Message // Optional conversation history (inserted between system and user prompts)
	MaxTokens    int       // Optional per-request output token cap; zero uses provider default
	// Temperature is an optional per-request sampling temperature; zero uses
	// the provider's client-level default. DSL generation/repair callers pin
	// this low (0.2) — syntax-strict output degrades fast at high temperature.
	Temperature float64
}

// StreamCallback is called for each token during streaming completion.
type StreamCallback func(content string, done bool)

// StreamingProvider extends CompletionProvider with streaming support.
type StreamingProvider interface {
	CompletionProvider
	CompleteStream(ctx context.Context, req CompletionRequest, cb StreamCallback) error
}

// TokenUsage tracks token consumption for cost control.
type TokenUsage struct {
	PromptTokens     int `json:"prompt_tokens"`
	CompletionTokens int `json:"completion_tokens"`
	TotalTokens      int `json:"total_tokens"`
}

// CompletionResult contains normalized provider output.
type CompletionResult struct {
	Provider     string
	Model        string
	Content      string
	FinishReason string
	Usage        TokenUsage
	Meta         map[string]any
}

// CompletionProvider is the interface implemented by external model providers.
type CompletionProvider interface {
	Name() string
	Available() bool
	Complete(ctx context.Context, req CompletionRequest) (*CompletionResult, error)
}

type executionSelection struct {
	Provider      string
	Model         string
	Engine        string
	Deterministic bool
}

// --- Function Calling types (OpenAI-compatible) ---

// ChatMessage supports all OpenAI message roles including tool calls and tool results.
type ChatMessage struct {
	Role       string      `json:"role"`                   // system, user, assistant, tool
	Content    *string     `json:"content,omitempty"`      // nullable for tool_calls-only assistant messages
	ToolCalls  []ToolCall  `json:"tool_calls,omitempty"`   // assistant's tool invocations
	ToolCallID string      `json:"tool_call_id,omitempty"` // for role=tool responses
	Name       string      `json:"name,omitempty"`         // tool name for role=tool
	Images     []ImagePart `json:"images,omitempty"`       // optional image parts for vision-capable models
}

// ImagePart is an inline base64-encoded image attached to a ChatMessage.
// It is additive: messages without images serialize exactly as before, and
// providers that do not support vision simply ignore it.
type ImagePart struct {
	MediaType  string `json:"media_type"`  // e.g. "image/png", "image/jpeg"
	DataBase64 string `json:"data_base64"` // raw base64 (no data: URI prefix)
}

// DataURI returns the image encoded as an RFC 2397 data URI, the form expected
// by OpenAI-compatible image_url content parts.
func (p ImagePart) DataURI() string {
	mediaType := p.MediaType
	if mediaType == "" {
		mediaType = "image/png"
	}
	return "data:" + mediaType + ";base64," + p.DataBase64
}

// TextContent is a helper to create a ChatMessage content string pointer.
func TextContent(s string) *string { return &s }

// ToolCall represents a single tool invocation from the LLM.
type ToolCall struct {
	ID       string       `json:"id"`
	Type     string       `json:"type"` // "function"
	Function FunctionCall `json:"function"`
}

// FunctionCall is the function name and JSON arguments string.
type FunctionCall struct {
	Name      string `json:"name"`
	Arguments string `json:"arguments"` // JSON string
}

// ToolDefinition describes a tool available to the LLM via function calling.
type ToolDefinition struct {
	Type     string         `json:"type"` // "function"
	Function FunctionSchema `json:"function"`
}

// FunctionSchema is the JSON Schema description of a function.
type FunctionSchema struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	Parameters  map[string]any `json:"parameters"`
}

// ChatCompletionRequest is a request that supports function calling.
type ChatCompletionRequest struct {
	Model       string
	Messages    []ChatMessage
	Tools       []ToolDefinition
	ToolChoice  any // "auto", "none", or specific tool
	MaxTokens   int
	Temperature float64
}

// ChatCompletionResult is the result of a function-calling-capable completion.
type ChatCompletionResult struct {
	Message      ChatMessage
	FinishReason string // "stop" or "tool_calls"
	Usage        TokenUsage
}

// ChatStreamCallback is called during streaming function-calling completion.
// On text tokens: content is non-empty, toolCalls is nil, done is false.
// On final: content may be empty, toolCalls contains accumulated calls (if any), done is true.
type ChatStreamCallback func(content string, toolCalls []ToolCall, done bool)

// FunctionCallingProvider extends CompletionProvider with tool/function calling support.
type FunctionCallingProvider interface {
	CompletionProvider
	CompleteChat(ctx context.Context, req ChatCompletionRequest) (*ChatCompletionResult, error)
	CompleteChatStream(ctx context.Context, req ChatCompletionRequest, cb ChatStreamCallback) (*ChatCompletionResult, error)
}

// ChatStreamEvent is a fine-grained streaming event from a function-calling
// capable completion. It mirrors the OpenAI SSE delta format, enabling
// downstream consumers (like agent.StreamEvent) to get real-time updates
// including incremental tool_call arguments.
type ChatStreamEvent struct {
	// Type discriminator:
	//   "text_delta"      — incremental text content
	//   "tool_use_start"  — a new tool_call begins (has ID, Name)
	//   "tool_use_delta"  — incremental tool_call arguments
	//   "tool_use_end"    — tool_call arguments complete (no new data)
	//   "finish"          — stream is done (has FinishReason, Usage)
	//   "error"           — stream error
	Type string

	// text_delta
	Text string

	// tool_use_start / tool_use_delta
	ToolCallIndex int    // positional index in the tool_calls array
	ToolCallID    string // only on tool_use_start
	ToolName      string // only on tool_use_start
	Arguments     string // incremental on delta

	// finish
	FinishReason string
	Usage        TokenUsage

	// error
	Error error
}

// StreamingFunctionCallingProvider extends FunctionCallingProvider with
// fine-grained streaming events via a channel.
type StreamingFunctionCallingProvider interface {
	FunctionCallingProvider

	// CompleteChatStreamEvents starts a streaming chat completion and returns
	// a channel of fine-grained events. The channel is closed when the stream
	// ends or on error. Canceling ctx stops the stream.
	CompleteChatStreamEvents(ctx context.Context, req ChatCompletionRequest) (<-chan ChatStreamEvent, error)
}
