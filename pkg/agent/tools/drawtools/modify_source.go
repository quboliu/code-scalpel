package drawtools

import (
	"context"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// ModifySourceTool produces a new version of existing engine source with one
// natural-language instruction applied. The point is *incremental* edits —
// adding a node, renaming, switching direction — without round-tripping the
// whole graph through the LLM's generation pipeline.
type ModifySourceTool struct {
	llmProvider agent.CompletionProvider
	llmModel    string
}

func (t *ModifySourceTool) Name() string { return "modify_diagram_source" }

// MaxResultSizeChars lets the full modified source reach the tool_result event
// (drawchat re-emits it as source.final); the default 4000-char SSE preview clips
// larger diagrams (e.g. drawio / excalidraw).
func (t *ModifySourceTool) MaxResultSizeChars() int { return 50_000 }

func (t *ModifySourceTool) Description() string {
	return "修改一张已有图时【必须】调用本工具，这是把改后源码送上画布的唯一通道——禁止把图源码写进聊天回复。对已有引擎源码做增量修改。输入：engine、current_source、instruction（中文修改指令）。返回 {engine, source} —— 修改后的完整新源码，会被系统自动注入画布。保持原 DSL 风格不变；仅做指令要求的最小改动。"
}

func (t *ModifySourceTool) IsReadOnly() bool        { return true }
func (t *ModifySourceTool) IsConcurrencySafe() bool { return true }
func (t *ModifySourceTool) Category() agent.ToolCategory {
	return agent.ToolCategoryGeneration
}

func (t *ModifySourceTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "engine", Type: "string", Required: true, Description: "引擎类型", Enum: SupportedEngines},
		{Name: "current_source", Type: "string", Required: true, Description: "当前 Monaco 编辑器中的完整源码"},
		{Name: "instruction", Type: "string", Required: true, Description: "中文修改指令，如「加一个『退款』状态，连到『已支付』」"},
	}
}

func (t *ModifySourceTool) Validate(args map[string]any) error {
	if !IsSupportedEngine(stringArg(args, "engine")) {
		return fmt.Errorf("engine must be one of %v", SupportedEngines)
	}
	if stringArg(args, "current_source") == "" {
		return fmt.Errorf("current_source is required")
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

func (t *ModifySourceTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.llmProvider == nil {
		return nil, fmt.Errorf("LLM provider not configured for modify_diagram_source")
	}
	engine := stringArg(args, "engine")
	current := stringArg(args, "current_source")
	instruction := stringArg(args, "instruction")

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
