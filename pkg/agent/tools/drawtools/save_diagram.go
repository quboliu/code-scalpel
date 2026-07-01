package drawtools

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
)

// SaveDiagramTool persists the diagram the agent just produced (engine + DSL
// source) into the acting user's Bucket — a user-level draft: owner = the
// authenticated user, bound to no project/codeset, unpublished. It reuses the
// existing diagramset.Service (CreateAIGenerated) so no persistence logic is
// duplicated; the only new thing is exposing the capability as a tool.
//
// "Save to Bucket" deliberately requires no project/codeset selection: per the
// asset model, the Bucket holds standalone owner drafts. The owner is resolved
// from the run context (agent.ActorUserIDFromContext) — seeded server-side from
// the authenticated user — and is never accepted as a tool argument, so the
// LLM cannot save under a spoofed owner (Fork-first consistency).
type SaveDiagramTool struct {
	Service *diagramset.Service
}

func (t *SaveDiagramTool) Name() string { return "save_diagram" }

func (t *SaveDiagramTool) Description() string {
	return "把当前生成/编辑好的图保存到用户 Bucket（用户级草稿：归当前用户所有、不绑任何项目、未发布）。输入：name（图名，必填）、engine（引擎，必填）、source（图的 DSL 源码，必填）、ir（drawio 专用，可选，取上一步工具结果的 ir）、description（可选简述）。常用在用户说「把这张图保存/存到 Workbench，命名为 X」时——直接用上一步生成的 engine + source 调用本工具；drawio 还要原样带上 ir。输出 {id, name, engine, message}。"
}

func (t *SaveDiagramTool) IsReadOnly() bool        { return false }
func (t *SaveDiagramTool) IsConcurrencySafe() bool { return false }
func (t *SaveDiagramTool) Category() agent.ToolCategory {
	return agent.ToolCategoryGeneration
}

func (t *SaveDiagramTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "name", Type: "string", Required: true, Description: "图的名字（用户指定的命名）"},
		{Name: "engine", Type: "string", Required: true, Description: "图的引擎", Enum: SupportedEngines},
		{Name: "source", Type: "string", Required: true, Description: "图的 DSL 源码（通常取自上一步 generate/modify 的结果）"},
		{Name: "ir", Type: "string", Required: false, Description: "drawio 专用：上一步 generate/modify 返回的 Semantic IR JSON；保存 drawio 时请原样传入"},
		{Name: "description", Type: "string", Required: false, Description: "可选的简短描述"},
	}
}

func (t *SaveDiagramTool) Validate(args map[string]any) error {
	if t.Service == nil {
		return fmt.Errorf("diagram set service not configured")
	}
	if stringArg(args, "name") == "" {
		return fmt.Errorf("name is required")
	}
	engine := stringArg(args, "engine")
	if !IsSupportedEngine(engine) {
		return fmt.Errorf("engine must be one of %v", SupportedEngines)
	}
	if stringArg(args, "source") == "" {
		return fmt.Errorf("source is required")
	}
	return nil
}

func (t *SaveDiagramTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	// Owner is the authenticated acting user, resolved from the run context —
	// never from args. No actor → fail closed (do not write under a zero owner).
	userID, ok := agent.ActorUserIDFromContext(ctx)
	if !ok {
		return nil, fmt.Errorf("save_diagram 需要认证用户身份（缺少 acting user）")
	}

	req := diagramset.CreateDiagramSetRequest{
		Name:        stringArg(args, "name"),
		Engine:      stringArg(args, "engine"),
		Source:      stringArg(args, "source"),
		IR:          json.RawMessage(stringArg(args, "ir")),
		Description: stringArg(args, "description"),
	}

	// CreateAIGenerated builds a Bucket draft: OwnerID=userID, source_kind=
	// ai_generated, Status=draft, no project binding, unpublished.
	saved, err := t.Service.CreateAIGenerated(req, userID)
	if err != nil {
		return nil, fmt.Errorf("save diagram to bucket: %w", err)
	}

	return map[string]any{
		"id":      saved.ID.String(),
		"name":    saved.Name,
		"engine":  saved.Engine,
		"message": fmt.Sprintf("已存到 Bucket，名为「%s」。", saved.Name),
	}, nil
}
