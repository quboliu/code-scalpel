package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
)

// Planner uses an LLM to decide the next action in the ReAct loop.
type Planner struct {
	llm   CompletionProvider
	model string
}

// NewPlanner creates a planner backed by the given LLM provider.
func NewPlanner(llm CompletionProvider, model string) *Planner {
	return &Planner{llm: llm, model: model}
}

const plannerSystemPrompt = `你是 Code Scalpel 智能分析引擎的规划器。你的任务是根据用户目标和已有的分析结果，决定下一步应该调用哪个工具。

可用工具列表：
%s

你必须返回严格的 JSON 格式（不要用 markdown code block 包裹）：
{
  "done": false,
  "tool_name": "工具名",
  "tool_args": "{\"project_id\":\"...\", ...}",
  "reasoning": "选择这个工具的理由"
}

当你认为已经收集了足够的信息来回答用户问题时，返回：
{
  "done": true,
  "reasoning": "已收集到足够信息，可以生成报告"
}

注意：
- tool_args 必须是 JSON 字符串（不是嵌套对象）
- project_id 是必需参数
- 不要重复调用已经成功执行过的相同工具（除非参数不同）
- 最多执行 %d 步`

// PlanNext decides the next action given the conversation history.
func (p *Planner) PlanNext(ctx context.Context, projectID string, goal string, history []stepRecord, availableTools []string, maxSteps int) (*plannedAction, error) {
	toolList := strings.Join(availableTools, ", ")
	systemPrompt := fmt.Sprintf(plannerSystemPrompt, toolList, maxSteps)

	var sb strings.Builder
	sb.WriteString(fmt.Sprintf("用户目标：%s\n\n项目 ID：%s\n\n", goal, projectID))

	if len(history) > 0 {
		sb.WriteString("已执行的步骤：\n")
		for _, step := range history {
			sb.WriteString(fmt.Sprintf("\n--- 步骤 %d ---\n", step.Number))
			sb.WriteString(fmt.Sprintf("工具：%s\n", step.ToolName))
			sb.WriteString(fmt.Sprintf("状态：%s\n", step.Status))
			if step.Output != "" {
				output := step.Output
				if len(output) > 2000 {
					output = output[:2000] + "...(已截断)"
				}
				sb.WriteString(fmt.Sprintf("结果摘要：%s\n", output))
			}
			if step.Error != "" {
				sb.WriteString(fmt.Sprintf("错误：%s\n", step.Error))
			}
		}
		sb.WriteString(fmt.Sprintf("\n已执行 %d/%d 步。请决定下一步操作。\n", len(history), maxSteps))
	} else {
		sb.WriteString("尚未执行任何步骤。请决定第一步操作。\n")
	}

	result, err := p.llm.Complete(ctx, CompletionRequest{
		Model:        p.model,
		SystemPrompt: systemPrompt,
		UserPrompt:   sb.String(),
	})
	if err != nil {
		return nil, fmt.Errorf("planner LLM call failed: %w", err)
	}

	return parsePlannerResponse(result.Content)
}

// stepRecord is a simplified step history entry for the planner.
type stepRecord struct {
	Number   int
	ToolName string
	Status   string
	Output   string
	Error    string
}

// parsePlannerResponse extracts the planned action from the LLM response.
func parsePlannerResponse(content string) (*plannedAction, error) {
	// Try to extract JSON from the response (LLM may wrap it in markdown)
	cleaned := strings.TrimSpace(content)
	if idx := strings.Index(cleaned, "{"); idx >= 0 {
		if end := strings.LastIndex(cleaned, "}"); end > idx {
			cleaned = cleaned[idx : end+1]
		}
	}

	var action plannedAction
	if err := json.Unmarshal([]byte(cleaned), &action); err != nil {
		return nil, fmt.Errorf("parse planner response: %w (raw: %s)", err, truncate(content, 500))
	}

	return &action, nil
}

func truncate(s string, maxLen int) string {
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen] + "..."
}
