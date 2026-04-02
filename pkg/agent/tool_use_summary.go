package agent

import (
	"fmt"
	"strings"
)

// GenerateToolUseSummary produces a compact summary of tool calls in a round.
// This is injected as a system-reminder after compact to help the LLM
// recall what tools were used and their outcomes.
func GenerateToolUseSummary(steps []StepCompleteData) string {
	if len(steps) == 0 {
		return ""
	}

	var sb strings.Builder
	sb.WriteString("[工具调用摘要] ")

	for i, step := range steps {
		if i > 0 {
			sb.WriteString("; ")
		}
		icon := "✅"
		if step.Status == "failed" {
			icon = "❌"
		}
		sb.WriteString(fmt.Sprintf("%s %s", icon, step.ToolName))
		if step.DurationMs > 0 {
			sb.WriteString(fmt.Sprintf("(%dms)", step.DurationMs))
		}
	}

	return sb.String()
}
