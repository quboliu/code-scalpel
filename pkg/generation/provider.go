package generation

import "context"

// Message represents a single message in a conversation.
type Message struct {
	Role    string `json:"role"`    // "system", "user", "assistant"
	Content string `json:"content"`
}

// CompletionRequest represents one provider completion request.
type CompletionRequest struct {
	Model        string
	SystemPrompt string
	UserPrompt   string
	History      []Message // Optional conversation history (inserted between system and user prompts)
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
