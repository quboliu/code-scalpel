package drawtools

import (
	"context"
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// GenerateSourceTool is the central LLM call in the DrawAgent flow: given an
// engine, an intent, optional context (e.g. a call subgraph from
// get_callers / borrow_diagram_style) and optional style hint, produce the
// engine's DSL ready for the canvas.
type GenerateSourceTool struct {
	llmProvider agent.CompletionProvider
	llmModel    string
}

func (t *GenerateSourceTool) Name() string { return "generate_diagram_source" }

func (t *GenerateSourceTool) Description() string {
	return "从零生成一张图的唯一通道：任何「生成 / 新建 / 重画」诉求都必须经本工具，禁止把图源码写进聊天回复。\n" +
		"何时用：画布为空、或用户要求整张重画时。何时不用：修改已有图（哪怕改动很大）用 modify_diagram_source；只是解读图用 explain_diagram。\n" +
		"engine：必须等于画布引擎（本会话已锁定，传其它值会被直接拒绝，见系统提示词【引擎锁定】节）。\n" +
		"intent：用自然语言完整描述图的内容与结构——节点、分组、连接关系、配色偏好都写清楚，详尽是优点。intent 描述「画什么」，不要在里面写引擎语法或源码。生成超时与 intent 长度无关，禁止为了「防超时」而缩写 intent。\n" +
		"context：其它工具返回的事实摘要（调用图、符号详情），有真实来源时才传，不要自己编。style_hint：borrow_diagram_style 返回的 style_fingerprint，用户点名要参考风格时才有。\n" +
		"输出 {engine, source}，source 由系统自动注入画布——你不需要也不允许复述它。生成内部自带一次「校验→修复」循环，返回即可用；失败时按错误文本里的【恢复指引】行动。"
}

func (t *GenerateSourceTool) IsReadOnly() bool        { return true }
func (t *GenerateSourceTool) IsConcurrencySafe() bool { return true }

// MaxResultSizeChars lets the full generated source reach the tool_result event
// (drawchat re-emits it as source.final). The default 4000-char SSE preview clips
// larger diagrams (e.g. drawio / excalidraw), which would silently drop the canvas.
func (t *GenerateSourceTool) MaxResultSizeChars() int { return 120_000 }
func (t *GenerateSourceTool) Category() agent.ToolCategory {
	return agent.ToolCategoryGeneration
}

func (t *GenerateSourceTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "engine", Type: "string", Required: true, Description: "目标引擎", Enum: SupportedEngines},
		{Name: "intent", Type: "string", Required: true, Description: "用户诉求的自然语言描述"},
		{Name: "chart_type", Type: "string", Required: false, Description: "图表类型（如 flowchart / sequence / class / state / er / callgraph / dag …），引导布局"},
		{Name: "context", Type: "string", Required: false, Description: "其它工具返回的事实摘要：调用图、模板、符号详情等"},
		{Name: "style_hint", Type: "string", Required: false, Description: "风格指引文本，通常是 borrow_diagram_style 的 style_fingerprint"},
	}
}

func (t *GenerateSourceTool) Validate(args map[string]any) error {
	engine := stringArg(args, "engine")
	if !IsSupportedEngine(engine) {
		return fmt.Errorf("engine must be one of %v", SupportedEngines)
	}
	if stringArg(args, "intent") == "" {
		return fmt.Errorf("intent is required")
	}
	return nil
}

func (t *GenerateSourceTool) SetLLMProvider(p agent.CompletionProvider, model string) {
	t.llmProvider = p
	t.llmModel = model
}

func (t *GenerateSourceTool) ApplyContextArgs(ctx context.Context, args map[string]any) {
	fillEngineFromContext(ctx, args)
}

func (t *GenerateSourceTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.llmProvider == nil {
		return nil, fmt.Errorf("LLM provider not configured for generate_diagram_source")
	}
	fillEngineFromContext(ctx, args)
	if err := enforceEngineLock(ctx, args); err != nil {
		return nil, err
	}
	engine := effectiveEngine(ctx, args)
	intent := stringArg(args, "intent")
	chartType := stringArg(args, "chart_type")
	contextInfo := stringArg(args, "context")
	styleHint := stringArg(args, "style_hint")

	if strings.EqualFold(strings.TrimSpace(engine), "drawio") {
		var userPrompt strings.Builder
		if chartType != "" {
			fmt.Fprintf(&userPrompt, "目标图表类型：%s\n", chartType)
		}
		fmt.Fprintf(&userPrompt, "用户诉求：%s\n", intent)
		if contextInfo != "" {
			fmt.Fprintf(&userPrompt, "\n已收集到的事实上下文（请基于此生成，不要捏造）：\n%s\n", contextInfo)
		}
		if styleHint != "" {
			fmt.Fprintf(&userPrompt, "\n风格参考（只提取颜色/分组/命名语义，不要复制坐标或 XML）：%s\n", styleHint)
		}
		userPrompt.WriteString("\n现在请直接给出完整 drawio mxXML。不要添加 markdown 围栏或解释文字。")
		source, err := generateDrawioXMLDirect(ctx, t.llmProvider, t.llmModel, userPrompt.String())
		if err != nil {
			return nil, err
		}
		return map[string]any{
			"engine": engine,
			"source": source,
		}, nil
	}

	sys := PromptCommon + EngineCheatsheet(engine)
	// excalidraw 引擎且带 chart_type 时，追加该图表类型的视觉规范。仅 excalidraw
	// 分支生效；未知类型 ExcalidrawChartSpec 返回空串，此时不追加。
	if strings.EqualFold(strings.TrimSpace(engine), "excalidraw") && chartType != "" {
		if spec := ExcalidrawChartSpec(chartType); spec != "" {
			sys += "\n" + spec + "\n"
		}
	}

	var userPrompt strings.Builder
	if chartType != "" {
		fmt.Fprintf(&userPrompt, "目标图表类型：%s\n", chartType)
	}
	fmt.Fprintf(&userPrompt, "用户诉求：%s\n", intent)
	if contextInfo != "" {
		fmt.Fprintf(&userPrompt, "\n已收集到的事实上下文（请基于此生成，不要捏造）：\n%s\n", contextInfo)
	}
	if styleHint != "" {
		fmt.Fprintf(&userPrompt, "\n风格参考（请尽量贴近）：%s\n", styleHint)
	}
	userPrompt.WriteString("\n现在请直接给出 ")
	userPrompt.WriteString(engine)
	userPrompt.WriteString(" 源码。不要添加 markdown 围栏或解释文字。")

	source, err := completeGeneralSourceWithRepair(ctx, t.llmProvider, t.llmModel, sys, userPrompt.String(), engine)
	if err != nil {
		return nil, err
	}
	return map[string]any{
		"engine": engine,
		"source": source,
	}, nil
}
