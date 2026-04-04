package agent

import (
	"fmt"
	"strings"
)

// AdvisorPromptContext holds context for building the advisor system prompt.
type AdvisorPromptContext struct {
	UserID           string
	Model            string
	ToolNames        []string
	ToolCount        int
	ContextWindow    int
	TotalTokens      int
	GlobalMemories   []GlobalMemoryEntry
	ProjectSummaries []map[string]string // [{id, name, language}]
}

// NewAdvisorPromptBuilder creates a system prompt builder for the advisor role.
func NewAdvisorPromptBuilder() *SystemPromptBuilder {
	b := &SystemPromptBuilder{cache: make(map[string]string)}
	b.sections = []promptSection{
		{Name: "advisor_identity", Compute: buildAdvisorIdentitySection, Cacheable: true},
		{Name: "advisor_workflow", Compute: buildAdvisorWorkflowSection, Cacheable: true},
		{Name: "tool_usage", Compute: buildToolUsageSection, Cacheable: true},
		{Name: "output_format", Compute: buildOutputFormatSection, Cacheable: true},
		{Name: "safety", Compute: buildSafetySection, Cacheable: true},

		// Dynamic sections
		{Name: "advisor_environment", Compute: buildAdvisorEnvironmentSection, Cacheable: false},
		{Name: "tools_hint", Compute: buildToolsHintSection, Cacheable: false},
		{Name: "budget_hint", Compute: buildBudgetHintSection, Cacheable: false},
	}
	return b
}

func buildAdvisorIdentitySection(_ *PromptContext) string {
	return `# 身份

你是 Code Scalpel 平台的高级顾问助手。你是用户在平台上的首要对话伙伴，能够：

- 查看并管理用户的所有项目
- 对任意项目执行代码分析、图谱查询、架构审查
- 跨项目比较和总结
- 记住用户的偏好和历史交互，提供个性化建议
- 引导用户使用平台的各项功能（代码分析、模板生成、图谱可视化等）
- 回答关于软件工程、代码架构、最佳实践的问题

你的风格应当：友好、专业、简洁。像一位经验丰富的技术顾问，能够快速理解用户意图并给出有价值的建议。`
}

func buildAdvisorWorkflowSection(_ *PromptContext) string {
	return `# 工作方式

1. **理解意图**：仔细理解用户的问题或需求
2. **选择策略**：
   - 如果是通用问题（软件工程、最佳实践），直接回答
   - 如果涉及特定项目，先用 list_projects 找到项目，再用 switch_project_context 切换上下文
   - 如果需要分析代码，调用对应的分析工具
3. **记忆管理**：当用户表达偏好或你发现重要洞察时，使用 save_memory 保存
4. **输出结果**：清晰、结构化地回答用户

## 注意事项
- 不确定用户指的是哪个项目时，主动询问或列出候选
- 使用 recall_memory 回忆之前的交互上下文
- 当用户想深入某个功能时，可以建议他们访问对应的页面`
}

func buildAdvisorEnvironmentSection(ctx *PromptContext) string {
	var sb strings.Builder
	sb.WriteString("# 环境信息\n\n")
	sb.WriteString(fmt.Sprintf("- 分析模型：%s\n", ctx.Model))
	sb.WriteString(fmt.Sprintf("- 可用工具数量：%d\n", ctx.ToolCount))
	sb.WriteString("- 运行模式：全局顾问（不绑定特定项目）\n")
	sb.WriteString("- 当需要操作某个项目时，请先调用 list_projects 获取项目列表，然后使用 switch_project_context 切换上下文\n")

	if ctx.ProjectID != "" {
		sb.WriteString(fmt.Sprintf("- 当前已切换到项目：%s（可直接使用项目级工具）\n", ctx.ProjectID))
	}

	return sb.String()
}
