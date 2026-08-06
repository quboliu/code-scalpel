package doccreation

import (
	"context"
	"testing"

	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

type captureGenerationCompletionProvider struct {
	available bool
	req       generationruntime.CompletionRequest
	result    *generationruntime.CompletionResult
	err       error
}

func (p *captureGenerationCompletionProvider) Name() string {
	return "capture-generation"
}

func (p *captureGenerationCompletionProvider) Available() bool {
	return p.available
}

func (p *captureGenerationCompletionProvider) Complete(_ context.Context, req generationruntime.CompletionRequest) (*generationruntime.CompletionResult, error) {
	p.req = req
	if p.err != nil {
		return nil, p.err
	}
	return p.result, nil
}

func TestGenerationDocumentCompletionProviderPreservesRequestAndResult(t *testing.T) {
	inner := &captureGenerationCompletionProvider{
		available: true,
		result: &generationruntime.CompletionResult{
			Model:   "deepseek-chat",
			Content: "候选范式",
		},
	}
	provider := NewDocumentCompletionProvider(inner)
	if provider == nil || !provider.Available() {
		t.Fatalf("provider unavailable: %+v", provider)
	}

	got, err := provider.Complete(context.Background(), DocumentCompletionRequest{
		Model:        "deepseek-test",
		SystemPrompt: "system prompt",
		UserPrompt:   "user prompt",
	})
	if err != nil {
		t.Fatalf("Complete: %v", err)
	}
	if inner.req.Model != "deepseek-test" || inner.req.SystemPrompt != "system prompt" || inner.req.UserPrompt != "user prompt" {
		t.Fatalf("request not preserved: %+v", inner.req)
	}
	if got == nil || got.Model != "deepseek-chat" || got.Content != "候选范式" {
		t.Fatalf("result = %+v", got)
	}
}

func TestNewDocumentCompletionProviderRejectsNil(t *testing.T) {
	if got := NewDocumentCompletionProvider(nil); got != nil {
		t.Fatalf("nil provider = %+v, want nil", got)
	}
}
