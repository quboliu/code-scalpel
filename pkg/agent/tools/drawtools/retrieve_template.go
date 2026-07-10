package drawtools

import (
	"context"
	"fmt"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
)

// RetrieveTemplateTool surfaces Diagram Sets search to the agent: take an
// intent (and optional engine / style reference / tag filter), return top-K
// matching templates so the agent can either reuse one outright or borrow its
// structure / style.
type DiagramTemplateSearchService interface {
	Search(userID uuid.UUID, req diagramset.SearchDiagramSetRequest) ([]diagramset.SearchMatch, error)
}

type RetrieveTemplateTool struct {
	Service DiagramTemplateSearchService
}

func (t *RetrieveTemplateTool) Name() string { return "retrieve_diagram_template" }

func (t *RetrieveTemplateTool) Description() string {
	return "在已索引的 Diagram Sets 库中检索与意图最相关的模板，返回 top-k 命中（id / name / engine / description / tags / 摘要 source / 相关度分数）。\n" +
		"何时用：仅当用户明确要求「参考模板 / 找现成的图 / 按库里某张图来」时。\n" +
		"何时不用：常规生成请求直接调 generate_diagram_source，不要先来查模板——检索空手而归只会浪费一步预算；检索结果为空时也不必向用户解释，直接生成即可。"
}

func (t *RetrieveTemplateTool) IsReadOnly() bool        { return true }
func (t *RetrieveTemplateTool) IsConcurrencySafe() bool { return true }
func (t *RetrieveTemplateTool) Category() agent.ToolCategory {
	return agent.ToolCategoryGeneration
}

func (t *RetrieveTemplateTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "intent", Type: "string", Required: true, Description: "用自然语言描述想画什么（驱动 content 路向量检索）"},
		{Name: "engine", Type: "string", Required: false, Description: "限定引擎，留空表示不限", Enum: SupportedEngines},
		{Name: "style_ref_id", Type: "string", Required: false, Description: "若已知一个风格参考模板 id，传入以激活 style 路检索"},
		{Name: "tags", Type: "array", Required: false, Description: "可选标签过滤（AND 语义）"},
		{Name: "top_k", Type: "integer", Required: false, Description: "返回数量上限，默认 6，最大 20"},
	}
}

func (t *RetrieveTemplateTool) Validate(args map[string]any) error {
	if t.Service == nil {
		return fmt.Errorf("diagram set service not configured")
	}
	intent, _ := args["intent"].(string)
	if intent == "" {
		return fmt.Errorf("intent is required")
	}
	if engine, ok := args["engine"].(string); ok && engine != "" && !IsSupportedEngine(engine) {
		return fmt.Errorf("unsupported engine: %s", engine)
	}
	return nil
}

func (t *RetrieveTemplateTool) ApplyContextArgs(ctx context.Context, args map[string]any) {
	fillEngineFromContext(ctx, args)
}

func (t *RetrieveTemplateTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	fillEngineFromContext(ctx, args)
	intent, _ := args["intent"].(string)
	engine := effectiveEngine(ctx, args)
	styleRef, _ := args["style_ref_id"].(string)
	topK := intArg(args, "top_k", 6)
	if topK > 20 {
		topK = 20
	}

	req := diagramset.SearchDiagramSetRequest{
		Intent:     intent,
		Engine:     engine,
		StyleRefID: styleRef,
		Tags:       stringSliceArg(args, "tags"),
		TopK:       topK,
	}
	matches, err := t.Service.Search(uuid.Nil, req)
	if err != nil {
		return nil, err
	}

	// Slim down the response so we don't push entire source strings into the
	// LLM context; the agent should explicitly call borrow_diagram_style or
	// fetch by id if it needs the full source body.
	type slim struct {
		ID          string             `json:"id"`
		Name        string             `json:"name"`
		Engine      string             `json:"engine"`
		Description string             `json:"description,omitempty"`
		Tags        []string           `json:"tags"`
		SourceHead  string             `json:"source_head"`
		Scores      map[string]float32 `json:"scores"`
		Final       float32            `json:"final"`
	}
	out := make([]slim, 0, len(matches))
	for i := range matches {
		m := &matches[i]
		tags := make([]string, 0, len(m.Diagram.Tags))
		for _, tg := range m.Diagram.Tags {
			tags = append(tags, tg.Tag)
		}
		head := m.Diagram.Source
		if len(head) > 240 {
			head = head[:240] + "…"
		}
		out = append(out, slim{
			ID:          m.Diagram.ID,
			Name:        m.Diagram.Name,
			Engine:      m.Diagram.Engine,
			Description: m.Diagram.Description,
			Tags:        tags,
			SourceHead:  head,
			Scores:      m.Scores,
			Final:       m.Final,
		})
	}
	return out, nil
}
