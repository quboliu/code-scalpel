package api

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

func TestAgentLLMAdapterPassesUserImages(t *testing.T) {
	provider := &captureFunctionCallingProvider{available: true}
	adapter := agentLLMAdapter{inner: provider}

	_, err := adapter.ChatComplete(context.Background(), agent.ChatCompletionRequest{
		Messages: []agent.Message{
			agent.TextImageMessage(agent.RoleUser, "看这张图", []generationruntime.ImagePart{{
				MediaType:  "image/png",
				DataBase64: "aW1hZ2U=",
			}}),
		},
	})
	if err != nil {
		t.Fatalf("ChatComplete: %v", err)
	}
	if len(provider.lastReq.Messages) != 1 {
		t.Fatalf("messages len = %d, want 1", len(provider.lastReq.Messages))
	}
	got := provider.lastReq.Messages[0]
	if got.Role != "user" || got.Content == nil || *got.Content != "看这张图" {
		t.Fatalf("unexpected user message: %+v", got)
	}
	if len(got.Images) != 1 || got.Images[0].MediaType != "image/png" || got.Images[0].DataBase64 != "aW1hZ2U=" {
		t.Fatalf("images not passed: %+v", got.Images)
	}
}

type captureFunctionCallingProvider struct {
	available bool
	lastReq   generationruntime.ChatCompletionRequest
}

func (p *captureFunctionCallingProvider) Name() string { return "capture" }

func (p *captureFunctionCallingProvider) Available() bool { return p.available }

func (p *captureFunctionCallingProvider) Complete(context.Context, generationruntime.CompletionRequest) (*generationruntime.CompletionResult, error) {
	return &generationruntime.CompletionResult{Provider: p.Name(), Model: "test", Content: "ok"}, nil
}

func (p *captureFunctionCallingProvider) CompleteChat(_ context.Context, req generationruntime.ChatCompletionRequest) (*generationruntime.ChatCompletionResult, error) {
	p.lastReq = req
	content := "ok"
	return &generationruntime.ChatCompletionResult{
		Message:      generationruntime.ChatMessage{Role: "assistant", Content: &content},
		FinishReason: "stop",
	}, nil
}

func (p *captureFunctionCallingProvider) CompleteChatStream(ctx context.Context, req generationruntime.ChatCompletionRequest, cb generationruntime.ChatStreamCallback) (*generationruntime.ChatCompletionResult, error) {
	res, err := p.CompleteChat(ctx, req)
	if err != nil {
		return nil, err
	}
	cb("ok", nil, false)
	cb("", nil, true)
	return res, nil
}
