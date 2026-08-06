package drawtools

import (
	"context"
	"fmt"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	"github.com/quboliu/code-scalpel/backend/pkg/diagramsets"
)

// BorrowStyleTool takes one template id and returns its style fingerprint
// (heuristic, deterministic) plus a short summary the generator can paste into
// its system prompt as "delivery should look like this."
//
// This is the cheap path: the fingerprint is the same string the indexer
// embeds as the style vector, so two diagrams "in the same style" by this
// tool's output are also nearby in style space.
type BorrowStyleTool struct {
	Service *diagramset.Service
}

func (t *BorrowStyleTool) Name() string { return "borrow_diagram_style" }

func (t *BorrowStyleTool) Description() string {
	return "取某个模板的「风格特征」摘要（颜色 / 形状 / 布局 / 主题），供 generate_diagram_source 在生成时套用相同风格。返回 {template_id, name, engine, style_fingerprint, source_head}。"
}

func (t *BorrowStyleTool) IsReadOnly() bool        { return true }
func (t *BorrowStyleTool) IsConcurrencySafe() bool { return true }
func (t *BorrowStyleTool) Category() agent.ToolCategory {
	return agent.ToolCategoryGeneration
}

func (t *BorrowStyleTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "template_id", Type: "string", Required: true, Description: "模板 UUID（通常来自 retrieve_diagram_template 的命中）"},
	}
}

func (t *BorrowStyleTool) Validate(args map[string]any) error {
	if t.Service == nil {
		return fmt.Errorf("diagram set service not configured")
	}
	raw, _ := args["template_id"].(string)
	if raw == "" {
		return fmt.Errorf("template_id is required")
	}
	if _, err := uuid.Parse(raw); err != nil {
		return fmt.Errorf("template_id must be a valid UUID")
	}
	return nil
}

func (t *BorrowStyleTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	id, _ := uuid.Parse(args["template_id"].(string))
	d, err := t.Service.Get(uuid.Nil, id)
	if err != nil {
		return nil, err
	}
	head := d.Source
	if len(head) > 320 {
		head = head[:320] + "…"
	}
	fp := diagramsets.ExtractStyleFingerprint(d.Engine, d.Source)
	return map[string]any{
		"template_id":       d.ID.String(),
		"name":              d.Name,
		"engine":            d.Engine,
		"style_fingerprint": fp,
		"source_head":       head,
	}, nil
}
