package drawtools

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
)

// ModifySourceTool produces a new version of existing engine source with one
// natural-language instruction applied. The point is *incremental* edits —
// adding a node, renaming, switching direction — without round-tripping the
// whole graph through the LLM's generation pipeline.
type ModifySourceTool struct {
	DiagramService *diagramset.Service
	llmProvider    agent.CompletionProvider
	llmModel       string
}

func (t *ModifySourceTool) Name() string { return "modify_diagram_source" }

// MaxResultSizeChars lets the full modified source reach the tool_result event
// (drawchat re-emits it as source.final); the default 4000-char SSE preview clips
// larger diagrams (e.g. drawio / excalidraw).
func (t *ModifySourceTool) MaxResultSizeChars() int { return 120_000 }

func (t *ModifySourceTool) Description() string {
	return "修改一张已有图的唯一通道：任何「修改 / 增删 / 调整」诉求都必须经本工具，禁止把改后源码写进聊天回复。\n" +
		"何时用：画布上已有内容且用户要在其基础上改。何时不用：空画布或整张重画用 generate_diagram_source。\n" +
		"engine：必须等于画布引擎（本会话已锁定，传其它值会被直接拒绝）。\n" +
		"来源优先级：优先传 diagram_set_id（服务端读取最新持久化源码作为权威版本），此时不要再贴 current_source；只有没有 diagram_set_id 时才传 current_source 全文。两者都不给会被拒绝。\n" +
		"修改方式选择（按改动性质，不是按改动大小）：\n" +
		"- drawio + 框选批注给出了精确 cell_id + 只改样式/颜色/文字 → 必须传 cell_patches（后端确定性直改，零 LLM、零风险），禁止全量重写。元素形如 {\"cell_id\":\"n1\",\"style\":{\"fillColor\":\"#f8cecc\"},\"value\":\"新标签\"}，style 合并进现有 style。\n" +
		"- excalidraw + 精确元素 id + 只改样式/文字/位置/增删单元素 → 必须传 element_patches（同为确定性直改；全量重写会经 LLM 摘要再生成，可能丢失手动精调的箭头折点）。\n" +
		"- 结构性改动（加减多个节点、重排布局）→ 只传 instruction，走 LLM 增量重写。\n" +
		"instruction：中文修改指令，指名道姓（「把『订单服务』改为红色」优于「改个颜色」）。\n" +
		"输出 {engine, source}——修改后的完整新源码，自动注入画布。契约：保持原 DSL 风格与未涉及部分不变，仅做指令要求的最小改动；失败时按错误文本里的【恢复指引】行动。"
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
		{Name: "diagram_set_id", Type: "string", Required: false, Description: "当前图集 ID。优先传此参数；服务端会用它读取最新持久化源码作为权威 current_source。"},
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
	fillEngineFromContext(ctx, args)
}

func (t *ModifySourceTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	fillEngineFromContext(ctx, args)
	if err := enforceEngineLock(ctx, args); err != nil {
		return nil, err
	}
	engine := effectiveEngine(ctx, args)
	current := t.resolveCurrentSource(ctx, args)
	instruction := stringArg(args, "instruction")

	if strings.EqualFold(strings.TrimSpace(engine), "drawio") {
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
		"\n\n最小改动示例——指令「把 B 的标签改成审核」：" +
		"\n修改前：\n  A[提交] --> B[检查]\n  B --> C[归档]" +
		"\n修改后：\n  A[提交] --> B[审核]\n  B --> C[归档]" +
		"\n只动被点名的部分；其余行（含空白、缩进、样式）逐字保留，不要顺手重构或重排。\n" +
		EngineCheatsheet(engine)
	user := fmt.Sprintf(
		"当前源码：\n%s\n\n修改指令：\n%s\n\n请输出修改后的完整 %s 源码，不要 markdown 围栏。",
		current, instruction, engine,
	)

	source, err := completeGeneralSourceWithRepair(ctx, t.llmProvider, t.llmModel, sys, user, engine)
	if err != nil {
		return nil, err
	}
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
