package rag

import (
	"context"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

type fakeCompletionProvider struct {
	req generation.CompletionRequest
}

func (fakeCompletionProvider) Name() string    { return "fake" }
func (fakeCompletionProvider) Available() bool { return true }

func (p *fakeCompletionProvider) Complete(_ context.Context, req generation.CompletionRequest) (*generation.CompletionResult, error) {
	p.req = req
	return &generation.CompletionResult{
		Provider: "fake",
		Model:    req.Model,
		Content:  "answer",
		Usage:    generation.TokenUsage{TotalTokens: 7},
	}, nil
}

func TestPipelineUsesInjectedSchemaReaderNoNeo4j(t *testing.T) {
	const projectID = "proj-1"
	files := fakeSourceFiles{
		"server.go": strings.Join([]string{
			"package main",
			"func Serve() {}",
		}, "\n"),
	}
	search := &memstore.SearchFake{
		Vector: map[string][]query.EntityHit{
			projectID: {{
				EntityID:   "func:Serve",
				Name:       "Serve",
				EntityType: "Function",
				File:       "server.go",
				StartLine:  2,
				EndLine:    2,
				Score:      0.9,
			}},
		},
		Fulltext:  map[string][]query.EntityHit{},
		Adjacency: map[string]map[string][]string{projectID: {}},
	}
	schema := &memstore.GraphSchemaFake{Schemas: map[string]string{projectID: "schema text"}}
	llm := &fakeCompletionProvider{}
	pipeline := NewPipeline(search, schema, nil, fakeEmbedder{}, llm, "fake-model", files)

	answer, err := pipeline.Answer(context.Background(), projectID, "what serves?", nil)
	if err != nil {
		t.Fatalf("Answer returned error: %v", err)
	}
	if answer.Answer != "answer" {
		t.Fatalf("Answer = %q, want answer", answer.Answer)
	}
	if len(schema.Calls) != 1 || schema.Calls[0] != projectID {
		t.Fatalf("schema calls = %#v, want %s", schema.Calls, projectID)
	}
	for _, want := range []string{"schema text", "func Serve()"} {
		if !strings.Contains(llm.req.SystemPrompt, want) {
			t.Fatalf("system prompt missing %q:\n%s", want, llm.req.SystemPrompt)
		}
	}
}
