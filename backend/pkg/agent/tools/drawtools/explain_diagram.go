package drawtools

import (
	"context"
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// ExplainDiagramTool reverses a piece of engine DSL into a natural-language
// summary the user (or the agent itself, before modifying) can read.
//
// Why a tool and not just "let the LLM do it inline": carving this out lets
// per-tool LLM routing (cheap model for explanation, capable model for
// generation) work without sprawling system prompts.
type ExplainDiagramTool struct {
	llmProvider agent.CompletionProvider
	llmModel    string
}

func (t *ExplainDiagramTool) Name() string { return "explain_diagram" }

func (t *ExplainDiagramTool) Description() string {
	return "对给定引擎源码做一段简短的中文解释（节点角色、关键路径、整体意图）。返回 {summary, key_elements}。"
}

func (t *ExplainDiagramTool) IsReadOnly() bool        { return true }
func (t *ExplainDiagramTool) IsConcurrencySafe() bool { return true }
func (t *ExplainDiagramTool) Category() agent.ToolCategory {
	return agent.ToolCategoryGeneration
}

func (t *ExplainDiagramTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "engine", Type: "string", Required: true, Description: "引擎类型", Enum: SupportedEngines},
		{Name: "source", Type: "string", Required: true, Description: "引擎源码"},
	}
}

func (t *ExplainDiagramTool) Validate(args map[string]any) error {
	engine := stringArg(args, "engine")
	if !IsSupportedEngine(engine) {
		return fmt.Errorf("engine must be one of %v", SupportedEngines)
	}
	if stringArg(args, "source") == "" {
		return fmt.Errorf("source is required")
	}
	return nil
}

// SetLLMProvider implements agent.LLMAwareTool — the per-tool LLM router
// injects the provider before each Execute call.
func (t *ExplainDiagramTool) SetLLMProvider(p agent.CompletionProvider, model string) {
	t.llmProvider = p
	t.llmModel = model
}

func (t *ExplainDiagramTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.llmProvider == nil {
		return nil, fmt.Errorf("LLM provider not configured for explain_diagram")
	}
	engine := stringArg(args, "engine")
	source := stringArg(args, "source")

	sys := "你是图表解释员。请用中文，对给定的引擎源码做一段不超过 120 字的解释，覆盖：" +
		"① 图表类型 ② 主要节点 / 角色 ③ 关键流转 ④ 整体意图。" +
		"末尾另起一行，给出 2-5 个『关键元素』点列表。不要复述源码本身。"
	user := fmt.Sprintf("引擎：%s\n源码：\n%s", engine, source)

	res, err := t.llmProvider.Complete(ctx, agent.CompletionRequest{
		Model:        t.llmModel,
		SystemPrompt: sys,
		UserPrompt:   user,
		MaxTokens:    generationMaxOutputTokens,
	})
	if err != nil {
		return nil, err
	}

	summary, keyElements := splitSummaryAndBullets(res.Content)
	return map[string]any{
		"summary":      summary,
		"key_elements": keyElements,
	}, nil
}

// splitSummaryAndBullets crudely splits an LLM response of the form
// "...summary...\n- item1\n- item2\n..." into prose + bullet list.
func splitSummaryAndBullets(s string) (string, []string) {
	lines := strings.Split(strings.TrimSpace(s), "\n")
	prose := []string{}
	bullets := []string{}
	for _, line := range lines {
		t := strings.TrimSpace(line)
		if strings.HasPrefix(t, "-") || strings.HasPrefix(t, "•") || strings.HasPrefix(t, "*") {
			bullets = append(bullets, strings.TrimSpace(strings.TrimLeft(t, "-•*")))
			continue
		}
		if t != "" {
			prose = append(prose, t)
		}
	}
	return strings.Join(prose, " "), bullets
}
