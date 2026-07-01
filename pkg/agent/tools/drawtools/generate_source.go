package drawtools

import (
	"context"
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
)

// GenerateSourceTool is the central LLM call in the DrawAgent flow: given an
// engine, an intent, optional context (e.g. a call subgraph from
// get_callers / borrow_diagram_style) and optional style hint, produce the
// engine's DSL ready for the canvas.
type GenerateSourceTool struct {
	llmProvider   agent.CompletionProvider
	llmModel      string
	runtimeConfig *runtimeconfig.Store
}

func (t *GenerateSourceTool) Name() string { return "generate_diagram_source" }

func (t *GenerateSourceTool) Description() string {
	return "生成一张图时【必须】调用本工具，这是把源码送上画布的唯一通道——禁止把图源码写进聊天回复。为指定引擎生成一段可直接渲染的 DSL 源码。输入：engine、intent（自然语言诉求）、chart_type（可选）、context（可选，传入由其它工具返回的事实摘要）、style_hint（可选，通常是 borrow_diagram_style 的 style_fingerprint）。输出 {engine, source}，source 会被系统自动注入画布。"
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
	applyForcedEngineArg(ctx, args)
}

func (t *GenerateSourceTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.llmProvider == nil {
		return nil, fmt.Errorf("LLM provider not configured for generate_diagram_source")
	}
	applyForcedEngineArg(ctx, args)
	engine := effectiveEngine(ctx, args)
	intent := stringArg(args, "intent")
	chartType := stringArg(args, "chart_type")
	contextInfo := stringArg(args, "context")
	styleHint := stringArg(args, "style_hint")

	if strings.EqualFold(strings.TrimSpace(engine), "drawio") {
		mode, err := drawioLayoutMode(ctx, t.runtimeConfig)
		if err != nil {
			return nil, err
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
			fmt.Fprintf(&userPrompt, "\n风格参考（只提取颜色/分组/命名语义，不要复制坐标或 XML）：%s\n", styleHint)
		}
		if mode == runtimeconfig.DrawioLayoutModeIRGraphviz {
			userPrompt.WriteString("\n请输出 drawio Semantic IR JSON object。")
			ir, irJSON, err := generateDrawioIR(ctx, t.llmProvider, t.llmModel, userPrompt.String())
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

	res, err := t.llmProvider.Complete(ctx, agent.CompletionRequest{
		Model:        t.llmModel,
		SystemPrompt: sys,
		UserPrompt:   userPrompt.String(),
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
