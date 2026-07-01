package drawtools

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
)

// ModifySourceTool produces a new version of existing engine source with one
// natural-language instruction applied. The point is *incremental* edits —
// adding a node, renaming, switching direction — without round-tripping the
// whole graph through the LLM's generation pipeline.
type ModifySourceTool struct {
	DiagramService *diagramset.Service
	llmProvider    agent.CompletionProvider
	llmModel       string
	runtimeConfig  *runtimeconfig.Store
}

func (t *ModifySourceTool) Name() string { return "modify_diagram_source" }

// MaxResultSizeChars lets the full modified source reach the tool_result event
// (drawchat re-emits it as source.final); the default 4000-char SSE preview clips
// larger diagrams (e.g. drawio / excalidraw).
func (t *ModifySourceTool) MaxResultSizeChars() int { return 120_000 }

func (t *ModifySourceTool) Description() string {
	return "修改一张已有图时【必须】调用本工具，这是把改后源码送上画布的唯一通道——禁止把图源码写进聊天回复。对已有引擎源码做增量修改。输入：engine、instruction（中文修改指令），优先传 diagram_set_id；有 diagram_set_id 时不要重复贴 current_source，后端会读取最新持久化源码。drawio 专用：当框选批注已经给出精确 cell_id 且只是改颜色/样式/文字时，优先传 cell_patches，让后端确定性直改，不要全量重写。excalidraw 专用：当框选批注已经给出精确元素 id 且指令只是改样式/文字/位置/增删单个元素时，优先传 element_patches，让后端确定性直改，不要全量重写（全量重写会经过 LLM 摘要再生成，可能丢失手动精调的箭头折点等细节）。返回 {engine, source} —— 修改后的完整新源码，会被系统自动注入画布。保持原 DSL 风格不变；仅做指令要求的最小改动。"
}

func (t *ModifySourceTool) IsReadOnly() bool        { return true }
func (t *ModifySourceTool) IsConcurrencySafe() bool { return true }
func (t *ModifySourceTool) Category() agent.ToolCategory {
	return agent.ToolCategoryGeneration
}

func (t *ModifySourceTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "engine", Type: "string", Required: true, Description: "引擎类型", Enum: SupportedEngines},
		{Name: "current_source", Type: "string", Required: false, Description: "当前 Monaco 编辑器中的完整源码兜底值。若有 diagram_set_id，无需重复贴当前源码，服务端会自动读取最新持久化内容；仅在没有 diagram_set_id 或服务端回读不可用时传入。"},
		{Name: "instruction", Type: "string", Required: true, Description: "中文修改指令，如「加一个『退款』状态，连到『已支付』」"},
		{Name: "cell_patches", Type: "string", Required: false, Description: `drawio direct 模式专用：JSON 数组字符串。框选批注给出精确 cell_id 且指令仅改样式/文字时优先使用，不要全量重写。元素形如 {"cell_id":"n1","style":{"fillColor":"#f8cecc","strokeColor":"#b85450"},"value":"新标签"}；style 会合并进现有 style，其它 key 保留。`},
		{Name: "element_patches", Type: "string", Required: false, Description: `excalidraw 专用：JSON 数组字符串。框选批注给出精确元素 id 且指令仅改样式/文字/位置或增删单个元素时优先使用，不要全量重写。元素形如：{"op":"style","id":"n3","changes":{"backgroundColor":"#ff0000"}}（changes 合并进元素顶层字段）、{"op":"text","id":"n3","text":"新文字"}（原生格式下会自动定位到该元素 boundElements 里的文字子元素）、{"op":"move","id":"n5","x":320,"y":180}、{"op":"add","skeleton":{"type":"rectangle","id":"n9","x":0,"y":0,"width":120,"height":60,"label":{"text":"新节点"}}}（skeleton 用骨架格式描述新元素）、{"op":"delete","id":"n2"}。未被 patch 涉及的元素/字段（包括手动精调过的箭头 points 坐标）保持逐字节不变。`},
		{Name: "current_ir", Type: "string", Required: false, Description: "drawio 专用：当前图的 Semantic IR JSON；如果工具结果里已有 ir，请原样传入"},
		{Name: "diagram_set_id", Type: "string", Required: false, Description: "当前图集 ID。优先传此参数；服务端会用它读取最新持久化源码作为权威 current_source，drawio IR 模式也会用它读取已持久化 IR。"},
	}
}

func (t *ModifySourceTool) Validate(args map[string]any) error {
	if !IsSupportedEngine(stringArg(args, "engine")) {
		return fmt.Errorf("engine must be one of %v", SupportedEngines)
	}
	if stringArg(args, "current_source") == "" && stringArg(args, "diagram_set_id") == "" {
		return fmt.Errorf("current_source or diagram_set_id is required")
	}
	if stringArg(args, "instruction") == "" {
		return fmt.Errorf("instruction is required")
	}
	return nil
}

func (t *ModifySourceTool) SetLLMProvider(p agent.CompletionProvider, model string) {
	t.llmProvider = p
	t.llmModel = model
}

func (t *ModifySourceTool) ApplyContextArgs(ctx context.Context, args map[string]any) {
	applyForcedEngineArg(ctx, args)
}

func (t *ModifySourceTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	applyForcedEngineArg(ctx, args)
	engine := effectiveEngine(ctx, args)
	current := t.resolveCurrentSource(ctx, args)
	instruction := stringArg(args, "instruction")

	if strings.EqualFold(strings.TrimSpace(engine), "drawio") {
		mode, err := drawioLayoutMode(ctx, t.runtimeConfig)
		if err != nil {
			return nil, err
		}
		if mode == runtimeconfig.DrawioLayoutModeIRGraphviz {
			if t.llmProvider == nil {
				return nil, fmt.Errorf("LLM provider not configured for modify_diagram_source")
			}
			currentIR := t.resolveCurrentIR(ctx, args)
			ir, irJSON, err := editDrawioIR(ctx, t.llmProvider, t.llmModel, currentIR, instruction, current)
			if err != nil {
				return nil, err
			}
			rendered, err := renderDrawioIR(ctx, ir, irJSON)
			if err != nil {
				return nil, err
			}
			return map[string]any{
				"engine": engine,
				"source": rendered.Source,
				"ir":     rendered.IRJSON,
			}, nil
		}

		if rawPatches := stringArg(args, "cell_patches"); rawPatches != "" {
			source, err := applyDrawioCellPatches(current, rawPatches)
			if err != nil {
				return nil, err
			}
			return map[string]any{
				"engine":            engine,
				"source":            source,
				"modification_mode": "cell_patches",
			}, nil
		}

		if t.llmProvider == nil {
			return nil, fmt.Errorf("LLM provider not configured for modify_diagram_source")
		}
		source, err := editDrawioXMLDirect(ctx, t.llmProvider, t.llmModel, current, instruction)
		if err != nil {
			return nil, err
		}
		return map[string]any{
			"engine": engine,
			"source": source,
		}, nil
	}

	if strings.EqualFold(strings.TrimSpace(engine), "excalidraw") {
		if rawPatches := stringArg(args, "element_patches"); rawPatches != "" {
			source, err := applyExcalidrawElementPatches(current, rawPatches)
			if err != nil {
				return nil, err
			}
			return map[string]any{
				"engine":            engine,
				"source":            source,
				"modification_mode": "element_patches",
			}, nil
		}

		if t.llmProvider == nil {
			return nil, fmt.Errorf("LLM provider not configured for modify_diagram_source")
		}
		source, err := editExcalidrawSkeletonDirect(ctx, t.llmProvider, t.llmModel, current, instruction)
		if err != nil {
			return nil, err
		}
		return map[string]any{
			"engine": engine,
			"source": source,
		}, nil
	}

	if t.llmProvider == nil {
		return nil, fmt.Errorf("LLM provider not configured for modify_diagram_source")
	}
	sys := PromptCommon +
		"\n本次任务是「增量修改」：保持原 DSL 风格 / 命名 / 缩进，只做指令要求的最小改动。" +
		"\n返回完整的新源码，不要 diff 格式。" +
		EngineCheatsheet(engine)
	user := fmt.Sprintf(
		"当前源码：\n%s\n\n修改指令：\n%s\n\n请输出修改后的完整 %s 源码，不要 markdown 围栏。",
		current, instruction, engine,
	)

	res, err := t.llmProvider.Complete(ctx, agent.CompletionRequest{
		Model:        t.llmModel,
		SystemPrompt: sys,
		UserPrompt:   user,
	})
	if err != nil {
		return nil, err
	}

	source := stripCodeFence(res.Content)
	return map[string]any{
		"engine": engine,
		"source": source,
	}, nil
}

func (t *ModifySourceTool) resolveCurrentSource(ctx context.Context, args map[string]any) string {
	fallback := stringArg(args, "current_source")
	if t.DiagramService == nil {
		return fallback
	}
	rawID := stringArg(args, "diagram_set_id")
	if rawID == "" {
		return fallback
	}
	diagramID, err := uuid.Parse(rawID)
	if err != nil {
		return fallback
	}
	userID, ok := agent.ActorUserIDFromContext(ctx)
	if !ok {
		return fallback
	}
	row, err := t.DiagramService.Get(userID, diagramID)
	if err != nil || row == nil {
		return fallback
	}
	if strings.TrimSpace(row.Source) == "" {
		return fallback
	}
	return row.Source
}

func (t *ModifySourceTool) resolveCurrentIR(ctx context.Context, args map[string]any) string {
	if currentIR := stringArg(args, "current_ir"); currentIR != "" {
		return currentIR
	}
	if t.DiagramService == nil {
		return ""
	}
	rawID := stringArg(args, "diagram_set_id")
	if rawID == "" {
		return ""
	}
	diagramID, err := uuid.Parse(rawID)
	if err != nil {
		return ""
	}
	userID, ok := agent.ActorUserIDFromContext(ctx)
	if !ok {
		return ""
	}
	row, err := t.DiagramService.Get(userID, diagramID)
	if err != nil || row == nil {
		return ""
	}
	if row.IR == nil {
		return ""
	}
	return strings.TrimSpace(*row.IR)
}
