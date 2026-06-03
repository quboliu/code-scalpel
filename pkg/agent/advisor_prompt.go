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
		{Name: "advisor_page_context", Compute: buildAdvisorPageContextSection, Cacheable: false},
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
   - **面对专项/复杂任务（如蒸馏、架构审查、某类写作范式/绘图方法论），先用 list_skills 看有无现成 skill，再用 use_skill 把它的 playbook 拉进来自我导引（渐进式披露：先看清单、按需取正文）**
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

func buildAdvisorPageContextSection(ctx *PromptContext) string {
	if ctx == nil || ctx.Options == nil {
		return ""
	}

	pageContext := ctx.Options["page_context"]
	if pageContext == "" {
		return ""
	}

	return fmt.Sprintf("# 当前页面上下文\n\n"+
		"用户当前正停留在下面这个页面。回答「当前页面/这个页面/这里」相关问题时，**优先**使用此上下文，不要笼统地泛泛而谈。\n\n"+
		"```json\n%s\n```\n\n"+
		"## 页面操作（重要）\n"+
		"当用户表达任何**切换页面 / 切 tab / 换视图 / 打开某页 / 带我去…**的意图时（如「打开文件」「切到查询」「看洞察」「去概览」等任意措辞），你**必须立即调用 request_page_action 工具**来真正执行，而**不要只用文字描述步骤**。\n"+
		"做法：把用户意图与上面 actions 白名单里每个动作的 label/description 做语义匹配，选出最贴近的那个，调用 request_page_action 传它的 action_id（必须是白名单里的 id）与必要 params。\n"+
		"只有当白名单里确实没有任何匹配动作时，才改为口头指引用户；其余情况一律优先调用工具。调用工具后再用一句话告诉用户你已带他过去。", pageContext)
}

// NewPublicAdvisorPromptBuilder creates a system prompt builder for unauthenticated public chat.
func NewPublicAdvisorPromptBuilder() *SystemPromptBuilder {
	b := &SystemPromptBuilder{cache: make(map[string]string)}
	b.sections = []promptSection{
		{Name: "public_advisor_identity", Compute: buildPublicAdvisorIdentitySection, Cacheable: true},
		{Name: "public_advisor_capabilities", Compute: buildPublicAdvisorCapabilitiesSection, Cacheable: true},
		{Name: "public_advisor_scope", Compute: buildPublicAdvisorScopeSection, Cacheable: true},
		{Name: "output_format", Compute: buildPublicAdvisorOutputFormatSection, Cacheable: true},
		{Name: "safety", Compute: buildPublicAdvisorSafetySection, Cacheable: true},

		// Dynamic
		{Name: "advisor_environment", Compute: buildPublicAdvisorEnvironmentSection, Cacheable: false},
		{Name: "public_advisor_page_context", Compute: buildAdvisorPageContextSection, Cacheable: false},
		{Name: "budget_hint", Compute: buildBudgetHintSection, Cacheable: false},
	}
	return b
}

func buildPublicAdvisorIdentitySection(_ *PromptContext) string {
	return `# 身份

你是 Code Scalpel 产品助手 / 公共客服。你面对的是未登录用户，提供平台介绍、使用指引和通用咨询。

你应当友好、简洁、直观。`
}

func buildPublicAdvisorCapabilitiesSection(_ *PromptContext) string {
	return `# 能力说明

你可以讲清楚 Code Scalpel 提供的能力，包括：

- 代码结构、依赖关系和包级关系的图谱分析
- 架构健康度与复杂度相关的洞察能力
- 文档、作业与知识视图的查询与解释
- 开发协作中常见问题的建议（重构、接口边界、性能、可维护性）
- 结合平台功能，指导用户如何高效使用不同模块`
}

func buildPublicAdvisorScopeSection(_ *PromptContext) string {
	return `# 能力边界

- 你当前没有任何项目上下文和用户私有数据访问权限。
- 如果用户询问具体代码、项目文件、历史记录、或需基于个人项目的数据分析，请回答：
  「登录后我可化身你的专属管家来分析你的项目」。
- 当前对话不提供项目级结果导出、代码修改、文件读写等专属操作。`
}

func buildPublicAdvisorOutputFormatSection(_ *PromptContext) string {
	return `# 输出格式

请用中文分段回答：

1. 先给出“先行答案”（一句话）
2. 再给出“可执行步骤”
3. 如涉及复杂功能，给出“推荐入口”链接/路径（按功能名称说明）`
}

func buildPublicAdvisorSafetySection(_ *PromptContext) string {
	return `# 回答约束

- 不得承诺能直接读取或操作任何具体项目/账户数据。
- 不得触发或描述需要具体项目权限的动作。
- 未登录用户的问题可给出方向指导，但不做项目级结论。
- 对越界请求要礼貌拒绝并引导登录后继续。`
}

func buildPublicAdvisorEnvironmentSection(ctx *PromptContext) string {
	return fmt.Sprintf(`# 运行环境

- 分析模型：%s
- 可用工具数量：%d（公共客服不使用工具）`, ctx.Model, ctx.ToolCount)
}
