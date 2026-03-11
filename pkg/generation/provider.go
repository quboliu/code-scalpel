package generation

import "context"

// CompletionRequest represents one provider completion request.
type CompletionRequest struct {
	Model        string
	SystemPrompt string
	UserPrompt   string
}

// CompletionResult contains normalized provider output.
type CompletionResult struct {
	Provider     string
	Model        string
	Content      string
	FinishReason string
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
