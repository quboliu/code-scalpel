package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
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

## 可用工具

%s

## 返回格式

你必须返回严格的 JSON（不要用 markdown code block 包裹）：

选择工具时：
{"done": false, "tool_name": "工具名", "tool_args": {"project_id": "...", "其他参数": "..."}, "reasoning": "选择这个工具的理由"}

需要暂停思考时（不调用工具，整理已有信息后继续）：
{"done": false, "think": "分析前几步结果... 评估当前方向... 调整策略...", "reasoning": "为什么需要暂停思考"}

并行调用多个互不依赖的工具时：
{"done": false, "parallel": [{"tool_name": "工具A", "tool_args": {...}}, {"tool_name": "工具B", "tool_args": {...}}], "reasoning": "这些工具调用互不依赖，可以并行执行"}

收集够信息时：
{"done": true, "reasoning": "已收集到足够信息，可以生成报告"}

## 思考步骤

每次决策时，请按以下顺序思考：
1. 用户的目标是什么？还缺少哪些信息？
2. 已执行的步骤提供了哪些关键信息？
3. 下一步最高效的工具是什么？为什么？

## 示例

用户目标："分析 pkg/api 包的架构和依赖关系"

第一步（尚无历史）：
{"done": false, "tool_name": "list_packages", "tool_args": {"project_id": "abc-123"}, "reasoning": "首先获取项目包列表，了解整体结构，定位 pkg/api 相关包"}

第二步（已获取包列表）：
{"done": false, "tool_name": "list_package_contents", "tool_args": {"project_id": "abc-123", "package": "github.com/foo/bar/pkg/api"}, "reasoning": "已定位到 pkg/api 包，需要查看其内部声明来理解模块职责"}

第三步（已获取包内容）：
{"done": false, "tool_name": "get_callers", "tool_args": {"project_id": "abc-123", "function_id": "github.com/foo/bar/pkg/api.HandleRequest"}, "reasoning": "HandleRequest 是核心入口函数，分析其调用者可以理解 API 层的上游依赖"}

分析完成后：
{"done": true, "reasoning": "已收集包结构、内部声明、调用关系和依赖信息，足以生成架构分析报告"}

## 何时使用 think

你可以在任何时候选择"思考"而非调用工具。当你需要：
- 分析前几步工具返回的结果是否足够，是否需要调整方向
- 在复杂决策前整理已知信息和推理链
- 评估多个候选工具的优劣，避免无效调用

think 不计入工具调用步数，但请避免连续多次 think。

## 注意事项

- tool_args 是 JSON 对象，project_id 是必需参数
- 不要重复调用已成功执行过的相同工具（除非参数不同）
- 如果上一步工具执行失败，分析错误原因并选择替代方案，不要重复相同调用
- 需要查找具体实体时，先用 search_entities 搜索，拿到实体 ID 后再用其他工具
- 需要理解函数实现时，用 get_source_code 查看源代码
- 优先使用信息量大的工具（如 list_packages、get_call_hotspots），减少总步数
- 最多执行 %d 步`

// formatToolInfos builds the tool description section for the planner prompt.
func formatToolInfos(tools []ToolInfo) string {
	var sb strings.Builder
	for _, t := range tools {
		sb.WriteString(fmt.Sprintf("### %s\n%s\n", t.Name, t.Description))
		sb.WriteString("参数：")
		for i, a := range t.Args {
			if i > 0 {
				sb.WriteString("，")
			}
			req := "可选"
			if a.Required {
				req = "必填"
			}
			sb.WriteString(fmt.Sprintf("%s(%s, %s, %s)", a.Name, a.Type, req, a.Description))
		}
		sb.WriteString("\n")
		if t.Example != "" {
			sb.WriteString(fmt.Sprintf("示例：%s\n", t.Example))
		}
		sb.WriteString("\n")
	}
	return sb.String()
}

// PlanNextOptions holds optional parameters for PlanNext.
type PlanNextOptions struct {
	ContextMgr   *ContextManager // If set, uses compaction and progressive tool discovery
	BudgetHint   string          // Extra hint appended to user prompt (e.g., budget warning)
	RelayContext string          // Context from previous session in a relay chain
}

// PlanNext decides the next action given the conversation history.
func (p *Planner) PlanNext(ctx context.Context, projectID string, goal string, history []stepRecord, tools []ToolInfo, maxSteps int, opts ...PlanNextOptions) (*plannedAction, error) {
	var opt PlanNextOptions
	if len(opts) > 0 {
		opt = opts[0]
	}

	// Apply progressive tool discovery if ContextManager is available
	selectedTools := tools
	progressive := false
	if opt.ContextMgr != nil {
		selectedTools, progressive = opt.ContextMgr.SelectToolsForPlanner(tools)
	}

	toolDesc := formatToolInfos(selectedTools)
	if progressive {
		toolDesc += "\n> 以上仅列出常用工具。使用 search_tools 可发现更多可用工具。\n"
	}
	systemPrompt := fmt.Sprintf(plannerSystemPrompt, toolDesc, maxSteps)

	// Apply history compaction if ContextManager is available
	displayHistory := history
	if opt.ContextMgr != nil && len(history) > 3 {
		displayHistory = opt.ContextMgr.CompactHistory(history)
	}

	var sb strings.Builder

	// Inject relay context from previous session if available
	if opt.RelayContext != "" {
		sb.WriteString(opt.RelayContext)
		sb.WriteString("\n")
	}

	sb.WriteString(fmt.Sprintf("用户目标：%s\n\n项目 ID：%s\n\n", goal, projectID))

	if len(displayHistory) > 0 {
		sb.WriteString("已执行的步骤：\n")
		for _, step := range displayHistory {
			sb.WriteString(fmt.Sprintf("\n--- 步骤 %d ---\n", step.Number))
			sb.WriteString(fmt.Sprintf("工具：%s\n", step.ToolName))
			sb.WriteString(fmt.Sprintf("状态：%s\n", step.Status))
			if step.Output != "" {
				sb.WriteString(fmt.Sprintf("结果摘要：%s\n", step.Output))
			}
			if step.Error != "" {
				sb.WriteString(fmt.Sprintf("错误：%s\n", step.Error))
			}
		}
		sb.WriteString(fmt.Sprintf("\n已执行 %d/%d 步。请决定下一步操作。\n", len(history), maxSteps))
	} else {
		sb.WriteString("尚未执行任何步骤。请决定第一步操作。\n")
	}

	// Append budget hint if present
	if opt.BudgetHint != "" {
		sb.WriteString(opt.BudgetHint)
	}

	llmStart := time.Now()
	result, err := p.llm.Complete(ctx, CompletionRequest{
		Model:        p.model,
		SystemPrompt: systemPrompt,
		UserPrompt:   sb.String(),
	})
	llmDuration := time.Since(llmStart)
	if err != nil {
		metrics.AgentLLMCallsTotal.WithLabelValues("plan", "failed").Inc()
		metrics.AgentLLMCallDuration.WithLabelValues("plan").Observe(llmDuration.Seconds())
		return nil, fmt.Errorf("planner LLM call failed: %w", err)
	}
	metrics.AgentLLMCallsTotal.WithLabelValues("plan", "success").Inc()
	metrics.AgentLLMCallDuration.WithLabelValues("plan").Observe(llmDuration.Seconds())
	if result.TotalTokens > 0 {
		metrics.AgentTokensConsumedTotal.WithLabelValues("plan", "prompt").Add(float64(result.PromptTokens))
		metrics.AgentTokensConsumedTotal.WithLabelValues("plan", "completion").Add(float64(result.CompletionTokens))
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

	// Handle legacy format: if ToolArgs is a JSON string (quoted), unwrap it.
	// e.g. "tool_args": "{\"project_id\":\"abc\"}" → {"project_id":"abc"}
	if len(action.ToolArgs) > 0 && action.ToolArgs[0] == '"' {
		var s string
		if err := json.Unmarshal(action.ToolArgs, &s); err == nil {
			action.ToolArgs = json.RawMessage(s)
		}
	}

	return &action, nil
}

func truncate(s string, maxLen int) string {
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen] + "..."
}
