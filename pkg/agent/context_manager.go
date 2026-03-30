package agent

import (
	"fmt"
	"strings"
)

// BudgetAction indicates what the engine should do based on token budget.
type BudgetAction int

const (
	BudgetOK       BudgetAction = iota // Normal execution
	BudgetWarning                       // Trigger compaction, continue
	BudgetCritical                      // Skip planner, go straight to synthesis
)

// highFreqTools are always loaded in the planner prompt regardless of total tool count.
var highFreqTools = map[string]bool{
	"list_packages":    true,
	"search_entities":  true,
	"get_entity_detail": true,
	"get_callers":      true,
	"execute_cypher":   true,
}

// progressiveToolThreshold: when total tools exceed this count,
// only high-frequency tools + search_tools are loaded in the planner prompt.
const progressiveToolThreshold = 15

// ContextManager manages context construction for the Planner and Synthesizer.
// It handles history compaction, token budget, and progressive tool discovery.
type ContextManager struct {
	tokenBudget int // per-session token budget (0 = unlimited)
}

// NewContextManager creates a context manager with the given token budget.
func NewContextManager(tokenBudget int) *ContextManager {
	return &ContextManager{tokenBudget: tokenBudget}
}

// CompactHistory applies layered compaction to step history for the planner.
//
// Strategy (rule-based, no LLM calls):
//   - Last 3 steps: full output preserved
//   - Earlier steps: only ToolName + Status + truncated output (≤200 chars)
//   - Failed steps: always preserve full error information
func (cm *ContextManager) CompactHistory(history []stepRecord) []stepRecord {
	if len(history) <= 3 {
		return history
	}

	compacted := make([]stepRecord, len(history))
	cutoff := len(history) - 3

	for i, step := range history {
		if i >= cutoff {
			// Recent 3 steps: keep full output
			compacted[i] = step
		} else if step.Status == "failed" {
			// Failed steps: always keep full error
			compacted[i] = step
		} else {
			// Older steps: compact output
			compacted[i] = stepRecord{
				Number:   step.Number,
				ToolName: step.ToolName,
				Status:   step.Status,
				Output:   compactOutput(step.Output),
				Error:    step.Error,
			}
		}
	}
	return compacted
}

// compactOutput reduces a tool output to a brief summary.
func compactOutput(output string) string {
	if len(output) <= 200 {
		return output
	}
	// Keep first 150 chars + indicator
	return output[:150] + "...(已压缩，如需完整数据请重新查询)"
}

// CompactHistoryForSynthesis applies compaction for the synthesizer.
// More generous than planner compaction: last 5 steps full, rest compacted to 500 chars.
func (cm *ContextManager) CompactHistoryForSynthesis(history []stepRecord) []stepRecord {
	if len(history) <= 5 {
		return history
	}

	compacted := make([]stepRecord, len(history))
	cutoff := len(history) - 5

	for i, step := range history {
		if i >= cutoff {
			compacted[i] = step
		} else if step.Status != "success" {
			compacted[i] = step
		} else {
			compacted[i] = stepRecord{
				Number:   step.Number,
				ToolName: step.ToolName,
				Status:   step.Status,
				Output:   compactOutputForSynthesis(step.Output),
				Error:    step.Error,
			}
		}
	}
	return compacted
}

// compactOutputForSynthesis reduces output for synthesis context (more generous).
func compactOutputForSynthesis(output string) string {
	if len(output) <= 500 {
		return output
	}
	return output[:400] + "\n...(数据已压缩)...\n" + output[len(output)-80:]
}

// CheckBudget evaluates the current token consumption against the budget.
func (cm *ContextManager) CheckBudget(promptTokens, completionTokens int) BudgetAction {
	if cm.tokenBudget <= 0 {
		return BudgetOK
	}

	total := promptTokens + completionTokens
	ratio := float64(total) / float64(cm.tokenBudget)

	switch {
	case ratio >= 0.9:
		return BudgetCritical
	case ratio >= 0.7:
		return BudgetWarning
	default:
		return BudgetOK
	}
}

// SelectToolsForPlanner returns the tool descriptions to include in the planner prompt.
// When total tools exceed the threshold, only high-frequency tools + search_tools are returned.
// The full tool list is still available via the search_tools meta-tool at runtime.
func (cm *ContextManager) SelectToolsForPlanner(allTools []ToolInfo) (selected []ToolInfo, progressive bool) {
	if len(allTools) <= progressiveToolThreshold {
		return allTools, false
	}

	selected = make([]ToolInfo, 0, len(highFreqTools)+1)
	for _, tool := range allTools {
		if highFreqTools[tool.Name] {
			selected = append(selected, tool)
		}
	}

	// Add the search_tools meta-tool
	selected = append(selected, searchToolsInfo())
	return selected, true
}

// searchToolsInfo returns the ToolInfo for the search_tools meta-tool.
func searchToolsInfo() ToolInfo {
	return ToolInfo{
		Name:        "search_tools",
		Description: "按关键词搜索可用工具。当你需要的功能不在已列出的工具中时使用此工具发现更多工具。返回匹配工具的名称和描述",
		Args: []ToolArgInfo{
			{Name: "query", Type: "string", Required: true, Description: "搜索关键词（如：循环依赖、复杂度、接口实现）"},
		},
		Example: `{"query":"循环依赖"}`,
	}
}

// SearchTools performs a keyword search across all tool descriptions.
// This is the backend for the search_tools meta-tool.
func (cm *ContextManager) SearchTools(allTools []ToolInfo, query string) string {
	query = strings.ToLower(query)
	var matches []ToolInfo
	for _, tool := range allTools {
		if strings.Contains(strings.ToLower(tool.Name), query) ||
			strings.Contains(strings.ToLower(tool.Description), query) {
			matches = append(matches, tool)
		}
	}

	if len(matches) == 0 {
		return fmt.Sprintf("未找到匹配 %q 的工具。请尝试其他关键词。", query)
	}

	var sb strings.Builder
	sb.WriteString(fmt.Sprintf("找到 %d 个匹配工具：\n\n", len(matches)))
	for _, tool := range matches {
		sb.WriteString(fmt.Sprintf("### %s\n%s\n", tool.Name, tool.Description))
		sb.WriteString("参数：")
		for i, a := range tool.Args {
			if i > 0 {
				sb.WriteString("，")
			}
			req := "可选"
			if a.Required {
				req = "必填"
			}
			sb.WriteString(fmt.Sprintf("%s(%s, %s, %s)", a.Name, a.Type, req, a.Description))
		}
		sb.WriteString("\n\n")
	}
	return sb.String()
}

// FormatBudgetHint returns a string hint for the planner about remaining token budget.
func (cm *ContextManager) FormatBudgetHint(action BudgetAction, promptTokens, completionTokens int) string {
	if cm.tokenBudget <= 0 || action == BudgetOK {
		return ""
	}
	total := promptTokens + completionTokens
	remaining := cm.tokenBudget - total
	pct := float64(total) * 100.0 / float64(cm.tokenBudget)

	switch action {
	case BudgetWarning:
		return fmt.Sprintf("\n⚠️ Token 预算使用 %.0f%%（剩余约 %d tokens）。请尽快收集剩余关键信息，准备生成报告。\n", pct, remaining)
	case BudgetCritical:
		return fmt.Sprintf("\n🛑 Token 预算即将耗尽（%.0f%%）。请立即结束分析，基于已有信息生成报告。\n", pct)
	default:
		return ""
	}
}
