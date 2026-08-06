package doccreation

import (
	"context"

	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

type generationDocumentCompletionProvider struct {
	inner generationruntime.CompletionProvider
}

func NewDocumentCompletionProvider(inner generationruntime.CompletionProvider) DocumentCompletionProvider {
	if inner == nil {
		return nil
	}
	return generationDocumentCompletionProvider{inner: inner}
}

func (p generationDocumentCompletionProvider) Available() bool {
	return p.inner.Available()
}

func (p generationDocumentCompletionProvider) Complete(ctx context.Context, req DocumentCompletionRequest) (*DocumentCompletionResult, error) {
	result, err := p.inner.Complete(ctx, generationruntime.CompletionRequest{
		Model:        req.Model,
		SystemPrompt: req.SystemPrompt,
		UserPrompt:   req.UserPrompt,
	})
	if err != nil {
		return nil, err
	}
	if result == nil {
		return nil, nil
	}
	return &DocumentCompletionResult{
		Model:   result.Model,
		Content: result.Content,
	}, nil
}
