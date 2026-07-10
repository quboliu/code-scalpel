package agent

import "fmt"

// NewSkillPromptBuilder creates a system prompt builder for skill execution.
// The key difference from the default builder:
// - Identity section is minimal (the skill's own prompt defines the role)
// - CustomPrompt section carries the full skill prompt
// - No fixed workflow steps — the agent decides autonomously
func NewSkillPromptBuilder() *SystemPromptBuilder {
	b := &SystemPromptBuilder{cache: make(map[string]string)}
	b.sections = []promptSection{
		{Name: "skill_identity", Compute: buildSkillIdentitySection, Cacheable: true},
		{Name: "skill_guidelines", Compute: buildSkillGuidelinesSection, Cacheable: true},
		{Name: "output_format", Compute: buildOutputFormatSection, Cacheable: true},
		{Name: "safety", Compute: buildSafetySection, Cacheable: true},

		// Dynamic
		{Name: "custom_prompt", Compute: buildCustomPromptSection, Cacheable: false}, // Skill's own prompt
		{Name: "skill_environment", Compute: buildSkillEnvironmentSection, Cacheable: false},
		{Name: "budget_hint", Compute: buildBudgetHintSection, Cacheable: false},
	}
	return b
}

// NewDrawPromptBuilder builds the system prompt for the draw surface. The
// generic skill builder injects code-analysis sections（「Markdown 报告」输出
// 格式、推荐 list_packages 的执行指南、提示 list_projects 的环境节）——这些
// 与 draw 契约（一两句话解释、工具白名单里根本没有那些工具）直接矛盾，曾把
// 模型推向报告式输出与不存在的工具。draw 的全部行为规范都在 drawchat 拼装的
// skill_prompt（PromptDrawAgentLoop + 引擎锁 + 引擎 cheatsheet）里，这里只做
// 最薄的装配，不添加任何与之竞争的指令。
func NewDrawPromptBuilder() *SystemPromptBuilder {
	b := &SystemPromptBuilder{cache: make(map[string]string)}
	b.sections = []promptSection{
		{Name: "draw_identity", Compute: buildDrawIdentitySection, Cacheable: true},
		{Name: "draw_prompt", Compute: buildDrawPromptSection, Cacheable: false},
		{Name: "draw_environment", Compute: buildDrawEnvironmentSection, Cacheable: false},
		{Name: "budget_hint", Compute: buildBudgetHintSection, Cacheable: false},
	}
	return b
}

func buildDrawIdentitySection(_ *PromptContext) string {
	return `# 执行模式

你正在以 Draw Agent 模式运行。下方「Draw Agent 行为规范」是本会话的最高行为准则：硬性工具契约、引擎锁定、工具预算与失败协议都以它为准。`
}

// buildDrawPromptSection emits the drawchat-assembled prompt raw — it already
// carries its own headers; wrapping it in「# 分析要求」would mislabel a drawing
// contract as an analysis brief.
func buildDrawPromptSection(ctx *PromptContext) string {
	if ctx.CustomPrompt == "" {
		return ""
	}
	return "# Draw Agent 行为规范\n\n" + ctx.CustomPrompt
}

func buildDrawEnvironmentSection(ctx *PromptContext) string {
	return fmt.Sprintf("# 环境信息\n\n- 模型：%s\n- 可用工具数量：%d", ctx.Model, ctx.ToolCount)
}

func buildSkillIdentitySection(_ *PromptContext) string {
	return `# 执行模式

你正在以 **Skill 模式** 运行。你拥有一组专属工具和专业角色定义（见下方"分析要求"），请基于你的角色自主规划分析策略。

你的行为方式：
- **自主决策**：根据分析目标自行决定调用哪些工具、调用顺序和次数
- **适应性强**：根据中间结果调整策略，不机械地执行固定步骤
- **目标导向**：始终围绕用户的分析目标，不做无关的工具调用`
}

func buildSkillGuidelinesSection(_ *PromptContext) string {
	return `# 执行指南

1. 先理解用户目标，规划大致分析方向
2. 从信息量最大的工具开始（如 list_packages 获取全局视图）
3. 根据初步结果决定是否需要深入某个方向
4. 可以并行调用多个独立工具
5. 收集到足够信息后，生成结构化报告
6. 不确定时，宁可多查一步，也不要凭空推测`
}

func buildSkillEnvironmentSection(ctx *PromptContext) string {
	env := fmt.Sprintf("# 环境信息\n\n- 分析模型：%s\n- 可用工具数量：%d\n", ctx.Model, ctx.ToolCount)
	if ctx.ProjectID != "" {
		env += fmt.Sprintf("- 当前项目 ID：%s\n- 所有工具都需要 project_id 参数，值为：%s\n", ctx.ProjectID, ctx.ProjectID)
	} else {
		env += "- 运行模式：全局（无固定项目绑定，需要先用 list_projects 获取项目 ID）\n"
	}
	return env
}
