package drawtools

import (
	"context"
	"encoding/xml"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
)

const simpleValidDrawioIR = `{"type":"flowchart","direction":"LR","nodes":[{"id":"a","label":"A","shape":"process"},{"id":"b","label":"B","shape":"process"}],"edges":[{"from":"a","to":"b","label":"ok","kind":"arrow","dir":"forward"}]}`

func TestGenerateSourceToolDrawioUsesIRRepairAndRenderer(t *testing.T) {
	provider := &fakeDrawioIRProvider{responses: []string{
		`{"type":"flowchart","direction":"LR","nodes":[{"id":"a","label":"A","shape":"process"}],"edges":[{"from":"a","to":"missing","label":"bad"}]}`,
		`{"type":"flowchart","direction":"LR","nodes":[{"id":"a","label":"A & <B> \"C\"","shape":"process"},{"id":"b","label":"B","shape":"db"}],"edges":[{"from":"a","to":"b","label":"ok","kind":"arrow","dir":"forward"}]}`,
	}}
	tool := &GenerateSourceTool{runtimeConfig: newDrawioModeStore(t, runtimeconfig.DrawioLayoutModeIRGraphviz)}
	tool.SetLLMProvider(provider, "test-model")

	out, err := tool.Execute(context.Background(), map[string]any{
		"engine": "drawio",
		"intent": "画一个 A 到 B 的流程",
	})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if provider.calls != 2 {
		t.Fatalf("provider calls = %d, want 2 repair path calls", provider.calls)
	}
	if !strings.Contains(provider.requests[1].UserPrompt, "edges[0].to") {
		t.Fatalf("repair prompt missing validation error: %s", provider.requests[1].UserPrompt)
	}

	res, ok := out.(map[string]any)
	if !ok {
		t.Fatalf("result type = %T, want map", out)
	}
	if res["engine"] != "drawio" {
		t.Fatalf("engine = %v, want drawio", res["engine"])
	}
	source, _ := res["source"].(string)
	ir, _ := res["ir"].(string)
	if source == "" || ir == "" {
		t.Fatalf("source/ir should both be present: source=%q ir=%q", source, ir)
	}
	if err := xml.Unmarshal([]byte(source), new(struct{})); err != nil {
		t.Fatalf("source is not well-formed XML: %v\n%s", err, source)
	}
	if strings.Contains(source, `geometry="`) {
		t.Fatalf("source must not contain geometry attribute: %s", source)
	}
	if !strings.Contains(source, `A &amp; &lt;B&gt; &quot;C&quot;`) {
		t.Fatalf("source missing escaped label: %s", source)
	}
	if !strings.Contains(ir, `"nodes"`) || strings.Contains(ir, "missing") {
		t.Fatalf("ir not normalized/repaired: %s", ir)
	}
}

func TestGenerateSourceToolForcedDrawEngineOverridesMermaidArg(t *testing.T) {
	provider := &fakeDrawioIRProvider{responses: []string{simpleValidDrawioIR}}
	tool := &GenerateSourceTool{runtimeConfig: newDrawioModeStore(t, runtimeconfig.DrawioLayoutModeIRGraphviz)}
	tool.SetLLMProvider(provider, "test-model")

	out, err := tool.Execute(agent.WithDrawEngine(context.Background(), "drawio"), map[string]any{
		"engine":     "mermaid",
		"intent":     "画一个 A 到 B 的流程",
		"chart_type": "flowchart",
	})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}

	assertDrawioToolResult(t, out)
	res := out.(map[string]any)
	if res["engine"] != "drawio" {
		t.Fatalf("engine = %v, want drawio", res["engine"])
	}
	if provider.calls != 1 {
		t.Fatalf("provider calls = %d, want 1", provider.calls)
	}
	if !strings.Contains(provider.requests[0].SystemPrompt, "语义 IR") {
		t.Fatalf("system prompt should use drawio IR path: %s", provider.requests[0].SystemPrompt)
	}
}

func TestModifySourceToolForcedDrawEngineOverridesMermaidArg(t *testing.T) {
	provider := &fakeDrawioIRProvider{responses: []string{simpleValidDrawioIR}}
	tool := &ModifySourceTool{runtimeConfig: newDrawioModeStore(t, runtimeconfig.DrawioLayoutModeIRGraphviz)}
	tool.SetLLMProvider(provider, "test-model")

	out, err := tool.Execute(agent.WithDrawEngine(context.Background(), "drawio"), map[string]any{
		"engine":         "mermaid",
		"current_source": "flowchart TD\nA-->B",
		"instruction":    "把 B 改成库存校验",
	})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}

	assertDrawioToolResult(t, out)
	res := out.(map[string]any)
	if res["engine"] != "drawio" {
		t.Fatalf("engine = %v, want drawio", res["engine"])
	}
}

func TestRetrieveTemplateToolForcedDrawEngineOverridesMermaidArg(t *testing.T) {
	service := &fakeTemplateSearchService{}
	tool := &RetrieveTemplateTool{Service: service}

	out, err := tool.Execute(agent.WithDrawEngine(context.Background(), "drawio"), map[string]any{
		"intent": "订单流程",
		"engine": "mermaid",
		"top_k":  3,
	})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if service.req.Engine != "drawio" {
		t.Fatalf("Search engine = %q, want drawio", service.req.Engine)
	}
	if service.req.TopK != 3 {
		t.Fatalf("Search top_k = %d, want 3", service.req.TopK)
	}
	if out == nil {
		t.Fatalf("Execute result should be a non-nil empty slice")
	}
}

func TestDispatcherAppliesForcedDrawEngineBeforeValidate(t *testing.T) {
	provider := &fakeDrawioIRProvider{responses: []string{simpleValidDrawioIR}}
	tool := &GenerateSourceTool{runtimeConfig: newDrawioModeStore(t, runtimeconfig.DrawioLayoutModeIRGraphviz)}
	tool.SetLLMProvider(provider, "test-model")

	registry := agent.NewToolRegistry()
	registry.MustRegister(tool)
	dispatcher := agent.NewToolDispatcher(registry)

	out, err := dispatcher.Dispatch(agent.WithDrawEngine(context.Background(), "drawio"), tool.Name(), map[string]any{
		"engine": "not-a-supported-engine",
		"intent": "画一个 A 到 B 的流程",
	})
	if err != nil {
		t.Fatalf("Dispatch: %v", err)
	}

	assertDrawioToolResult(t, out)
}

func TestRegistryExecutorAppliesForcedDrawEngineBeforeValidate(t *testing.T) {
	provider := &fakeDrawioIRProvider{responses: []string{simpleValidDrawioIR}}
	tool := &GenerateSourceTool{runtimeConfig: newDrawioModeStore(t, runtimeconfig.DrawioLayoutModeIRGraphviz)}
	tool.SetLLMProvider(provider, "test-model")

	registry := agent.NewToolRegistry()
	registry.MustRegister(tool)
	executor := agent.NewRegistryToolExecutor(registry)

	typed, _, err := executor.ExecuteTyped(agent.WithDrawEngine(context.Background(), "drawio"), tool.Name(), `{"engine":"not-a-supported-engine","intent":"画一个 A 到 B 的流程"}`)
	if err != nil {
		t.Fatalf("ExecuteTyped: %v", err)
	}

	assertDrawioToolResult(t, typed)
}

func TestEngineCheatsheetDrawioUsesDirectXMLPath(t *testing.T) {
	got := EngineCheatsheet("drawio")
	if !strings.Contains(got, "mxXML") || !strings.Contains(got, "mxGeometry") {
		t.Fatalf("drawio cheatsheet should describe direct mxXML path: %s", got)
	}
	if strings.Contains(got, "Semantic IR") {
		t.Fatalf("drawio public cheatsheet must not describe IR as default path: %s", got)
	}
}

func assertDrawioToolResult(t *testing.T, out any) {
	t.Helper()
	res, ok := out.(map[string]any)
	if !ok {
		t.Fatalf("result type = %T, want map", out)
	}
	source, _ := res["source"].(string)
	if !strings.HasPrefix(strings.TrimSpace(source), "<mxfile") {
		t.Fatalf("source should start with <mxfile: %s", source)
	}
	if err := xml.Unmarshal([]byte(source), new(struct{})); err != nil {
		t.Fatalf("source is not well-formed XML: %v\n%s", err, source)
	}
	if ir, _ := res["ir"].(string); !strings.Contains(ir, `"nodes"`) {
		t.Fatalf("result should include normalized IR: %v", res["ir"])
	}
}

type fakeDrawioIRProvider struct {
	responses []string
	requests  []agent.CompletionRequest
	calls     int
}

func (p *fakeDrawioIRProvider) Name() string { return "fake-drawio-ir" }

func (p *fakeDrawioIRProvider) Available() bool { return true }

func (p *fakeDrawioIRProvider) Complete(_ context.Context, req agent.CompletionRequest) (*agent.CompletionResult, error) {
	p.requests = append(p.requests, req)
	content := p.responses[len(p.responses)-1]
	if p.calls < len(p.responses) {
		content = p.responses[p.calls]
	}
	p.calls++
	return &agent.CompletionResult{Content: content}, nil
}

type fakeTemplateSearchService struct {
	req diagramset.SearchDiagramSetRequest
}

func (s *fakeTemplateSearchService) Search(_ uuid.UUID, req diagramset.SearchDiagramSetRequest) ([]diagramset.SearchMatch, error) {
	s.req = req
	return []diagramset.SearchMatch{}, nil
}

func newDrawioModeStore(t *testing.T, mode string) *runtimeconfig.Store {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	if err := db.AutoMigrate(&models.RuntimeConfig{}); err != nil {
		t.Fatalf("migrate runtime_configs: %v", err)
	}
	store := runtimeconfig.NewStore(db, &config.Config{})
	if mode != "" {
		if _, err := store.UpdateDiagram(context.Background(), runtimeconfig.DiagramPatch{DrawioLayoutMode: &mode}, nil); err != nil {
			t.Fatalf("UpdateDiagram: %v", err)
		}
	}
	return store
}
