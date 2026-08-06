package dlp

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

type LLMReviewer struct {
	provider agent.CompletionProvider
	model    string
}

func NewLLMReviewer(provider agent.CompletionProvider, model string) *LLMReviewer {
	return &LLMReviewer{provider: provider, model: model}
}

func (r *LLMReviewer) Status() string {
	if r == nil || r.provider == nil {
		return "unavailable"
	}
	if !r.provider.Available() {
		return "provider_unavailable"
	}
	return "configured"
}

func (r *LLMReviewer) Review(ctx context.Context, req SemanticReviewRequest) (*SemanticReviewResult, error) {
	if r == nil || r.provider == nil || !r.provider.Available() {
		return &SemanticReviewResult{}, nil
	}
	result, err := r.provider.Complete(ctx, agent.CompletionRequest{
		Model: r.model,
		SystemPrompt: strings.TrimSpace(`You are a DLP reviewer. You only receive already-redacted text.
Return strict JSON: {"findings":[]}. Do not reconstruct or guess original sensitive values.`),
		UserPrompt: "Review this redacted text for remaining sensitive categories. Text:\n\n" + req.RedactedText,
	})
	if err != nil {
		return nil, err
	}
	var payload struct {
		Findings []Finding `json:"findings"`
	}
	if err := json.Unmarshal([]byte(result.Content), &payload); err != nil {
		return &SemanticReviewResult{}, nil
	}
	return &SemanticReviewResult{Findings: payload.Findings}, nil
}
