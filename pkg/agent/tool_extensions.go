package agent

// ToolWithPrompt is an optional interface for tools that contribute
// a section to the system prompt (e.g. usage guidelines).
type ToolWithPrompt interface {
	Tool
	Prompt() string
}

// ToolWithSummary is an optional interface for tools that provide
// a compact summary of their invocation for UI display.
type ToolWithSummary interface {
	Tool
	GetToolUseSummary(input map[string]any) string
}

// ToolWithActivity is an optional interface for tools that provide
// an activity description shown in spinners/progress UI.
// Example: "正在查询包结构...", "正在搜索 'handleRequest'..."
type ToolWithActivity interface {
	Tool
	GetActivityDescription(input map[string]any) string
}

// ToolDestructive is an optional interface for tools that can perform
// irreversible operations (delete, overwrite, send).
type ToolDestructive interface {
	Tool
	IsDestructive(input map[string]any) bool
}

// ToolWithPath is an optional interface for tools that operate on a file path.
type ToolWithPath interface {
	Tool
	GetPath(input map[string]any) string
}

// CollectToolPrompts gathers prompt contributions from all tools that
// implement ToolWithPrompt. Returns empty string if no tools contribute.
func CollectToolPrompts(registry *ToolRegistry) string {
	var prompts []string
	for _, tool := range registry.List() {
		if tp, ok := tool.(ToolWithPrompt); ok {
			if p := tp.Prompt(); p != "" {
				prompts = append(prompts, p)
			}
		}
	}
	if len(prompts) == 0 {
		return ""
	}
	result := "# 工具专有说明\n\n"
	for _, p := range prompts {
		result += p + "\n\n"
	}
	return result
}
