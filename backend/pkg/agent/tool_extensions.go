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

// ToolResultPromptRetention describes how a tool result may be projected into
// an LLM prompt. Raw tool result persistence is always lossless and is not
// controlled by this value.
type ToolResultPromptRetention string

const (
	// ToolResultPromptRetentionRawFull keeps the complete raw result in prompts.
	// It is the fail-safe default for every tool.
	ToolResultPromptRetentionRawFull ToolResultPromptRetention = "raw_full"

	// ToolResultPromptRetentionRefetchable allows prompt projection to replace
	// older result content with a compact reference because the tool can fetch it
	// again. The projection policy decides when and how to perform that reduction.
	ToolResultPromptRetentionRefetchable ToolResultPromptRetention = "refetchable"
)

// ToolWithResultPromptRetention is an optional capability for tools whose
// results can be fetched again. Read-only execution does not imply
// refetchability and must never be used to infer this capability.
type ToolWithResultPromptRetention interface {
	Tool
	ResultPromptRetention() ToolResultPromptRetention
}

// ResultPromptRetentionFor returns the fail-safe prompt retention for a tool.
// Only an explicit, valid refetchable declaration permits prompt reduction.
func ResultPromptRetentionFor(tool Tool) ToolResultPromptRetention {
	retentionTool, ok := tool.(ToolWithResultPromptRetention)
	if ok && retentionTool.ResultPromptRetention() == ToolResultPromptRetentionRefetchable {
		return ToolResultPromptRetentionRefetchable
	}
	return ToolResultPromptRetentionRawFull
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
