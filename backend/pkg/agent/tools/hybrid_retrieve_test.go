package tools

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
)

// TestHybridRetrieveToolMetadata pins the tool's identity + capability declarations so a
// rename / mis-categorisation that would silently drop it from the QA graph tool set is
// caught at unit time.
func TestHybridRetrieveToolMetadata(t *testing.T) {
	tool := &HybridRetrieveTool{Retriever: rag.NewHybridRetriever(nil, nil)}
	if tool.Name() != "hybrid_retrieve" {
		t.Fatalf("name = %q, want hybrid_retrieve", tool.Name())
	}
	if tool.Category() != agent.ToolCategoryGraph {
		t.Fatalf("category = %q, want graph", tool.Category())
	}
	if !tool.IsReadOnly() || !tool.IsConcurrencySafe() {
		t.Fatalf("hybrid_retrieve must be read-only + concurrency-safe")
	}
	// query + project_id are the load-bearing required params.
	var sawQuery, sawProject bool
	for _, p := range tool.Parameters() {
		if p.Name == "query" && p.Required {
			sawQuery = true
		}
		if p.Name == "project_id" && p.Required {
			sawProject = true
		}
	}
	if !sawQuery || !sawProject {
		t.Fatalf("expected required query + project_id params, got %+v", tool.Parameters())
	}
}

// TestHybridRetrieveToolValidate asserts the arg contract: both project_id and query are
// required (Validate is the gate the executor runs before Execute).
func TestHybridRetrieveToolValidate(t *testing.T) {
	tool := &HybridRetrieveTool{Retriever: rag.NewHybridRetriever(nil, nil)}
	if err := tool.Validate(map[string]any{}); err == nil {
		t.Fatal("expected error when project_id missing")
	}
	if err := tool.Validate(map[string]any{"project_id": "p1"}); err == nil {
		t.Fatal("expected error when query missing")
	}
	if err := tool.Validate(map[string]any{"project_id": "p1", "query": "find auth"}); err != nil {
		t.Fatalf("valid args rejected: %v", err)
	}
}

// TestHybridRetrieveToolNilRetrieverErrors guards that a tool with no retriever wired
// fails loudly instead of nil-panicking.
func TestHybridRetrieveToolNilRetrieverErrors(t *testing.T) {
	tool := &HybridRetrieveTool{}
	_, err := tool.Execute(context.Background(), map[string]any{"project_id": "p1", "query": "q"})
	if err == nil {
		t.Fatal("expected error when retriever is nil")
	}
}

// TestRegisterHybridRetrieveToolSkipsNil asserts a nil retriever is a no-op registration
// (the tool is simply absent), while a real retriever registers under the expected name.
func TestRegisterHybridRetrieveToolSkipsNil(t *testing.T) {
	r := agent.NewToolRegistry()
	RegisterHybridRetrieveTool(r, nil)
	if _, ok := r.Get("hybrid_retrieve"); ok {
		t.Fatal("nil retriever should not register the tool")
	}

	RegisterHybridRetrieveTool(r, rag.NewHybridRetriever(nil, nil))
	tool, ok := r.Get("hybrid_retrieve")
	if !ok {
		t.Fatal("real retriever should register hybrid_retrieve")
	}
	if tool.Name() != "hybrid_retrieve" {
		t.Fatalf("registered tool name = %q", tool.Name())
	}
}

// TestHybridRetrieveResultShape pins the concrete typed result the tool returns — the QA
// panel builder type-switches on exactly this shape (*rag.HybridRetrieveResult) to map
// the metadata into the pipeline retrieval rows. A field rename here breaks panel parity.
func TestHybridRetrieveResultShape(t *testing.T) {
	res := &rag.HybridRetrieveResult{
		Results: []rag.RetrievalResult{{EntityID: "e1", Name: "Foo", Source: "hybrid"}},
		Meta:    &rag.RetrievalMetadata{VectorHits: 3, KeywordHits: 5, GraphHits: 2, FusedTotal: 8, VectorMs: 12},
	}
	if len(res.Results) != 1 || res.Results[0].EntityID != "e1" {
		t.Fatalf("results shape wrong: %+v", res.Results)
	}
	if res.Meta.VectorHits != 3 || res.Meta.FusedTotal != 8 {
		t.Fatalf("meta shape wrong: %+v", res.Meta)
	}
}
