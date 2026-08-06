package graph

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

type captureCompletionProvider struct {
	req generation.CompletionRequest
}

func (p *captureCompletionProvider) Name() string    { return "capture" }
func (p *captureCompletionProvider) Available() bool { return true }
func (p *captureCompletionProvider) Complete(_ context.Context, req generation.CompletionRequest) (*generation.CompletionResult, error) {
	p.req = req
	return &generation.CompletionResult{Content: "这是答案。"}, nil
}

func TestAskQuestionCypherOnlyUsesInjectedGraphSchemaReader(t *testing.T) {
	projectID := uuid.New()
	reader := &memstore.GraphSchemaFake{
		Schemas: map[string]string{projectID.String(): "## 节点类型\n- [Entity Function]: 2 个"},
	}
	provider := &captureCompletionProvider{}
	svc := &Service{schemaReader: reader, llmProvider: provider}

	resp, err := svc.askQuestionCypherOnly(context.Background(), projectID, "有哪些函数？", nil)
	if err != nil {
		t.Fatalf("askQuestionCypherOnly returned error: %v", err)
	}
	if resp.Answer != "这是答案。" {
		t.Fatalf("answer = %q, want fake provider answer", resp.Answer)
	}
	if len(reader.Calls) != 1 || reader.Calls[0] != projectID.String() {
		t.Fatalf("schema calls = %#v, want project id", reader.Calls)
	}
	if !strings.Contains(provider.req.SystemPrompt, "## 节点类型\n- [Entity Function]: 2 个") {
		t.Fatalf("system prompt did not include injected schema:\n%s", provider.req.SystemPrompt)
	}
	if provider.req.UserPrompt != "有哪些函数？" {
		t.Fatalf("user prompt = %q, want original question", provider.req.UserPrompt)
	}
}

func TestAskQuestionCypherOnlyFallsBackWhenGraphSchemaReaderFails(t *testing.T) {
	projectID := uuid.New()
	reader := &memstore.GraphSchemaFake{Errors: map[string]error{projectID.String(): errors.New("boom")}}
	provider := &captureCompletionProvider{}
	svc := &Service{schemaReader: reader, llmProvider: provider}

	_, err := svc.askQuestionCypherOnly(context.Background(), projectID, "q?", nil)
	if err != nil {
		t.Fatalf("askQuestionCypherOnly returned error: %v", err)
	}
	if !strings.Contains(provider.req.SystemPrompt, "Schema unavailable") {
		t.Fatalf("system prompt did not include fallback schema:\n%s", provider.req.SystemPrompt)
	}
}

func TestAskQuestionCypherOnlyFallsBackWhenGraphSchemaReaderMissing(t *testing.T) {
	provider := &captureCompletionProvider{}
	svc := &Service{llmProvider: provider}

	_, err := svc.askQuestionCypherOnly(context.Background(), uuid.New(), "q?", nil)
	if err != nil {
		t.Fatalf("askQuestionCypherOnly returned error: %v", err)
	}
	if !strings.Contains(provider.req.SystemPrompt, "Schema unavailable") {
		t.Fatalf("system prompt did not include fallback schema:\n%s", provider.req.SystemPrompt)
	}
}
