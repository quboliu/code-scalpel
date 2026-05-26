package agent

import (
	_ "embed" // 给 //go:embed prompts/graph_first.md 用（仅 string 类型不引用 embed.FS）
	"fmt"
	"os"
	"strings"
	"sync"
)

const (
	SectionIdentity        = "identity"
	SectionWorkflow        = "workflow"
	SectionToolUsage       = "tool_usage"
	SectionOutputFormat    = "output_format"
	SectionSafety          = "safety"
	SectionGraphFirst      = "graph_first"
	SectionMemory          = "memory"
	SectionEnvironment     = "environment"
	SectionToolsHint       = "tools_hint"
	SectionBudgetHint      = "budget_hint"
	SectionRelayContext    = "relay_context"
	SectionCustomPrompt    = "custom_prompt"
)

//go:embed prompts/graph_first.md
var graphFirstPrompt string

// PromptContext holds dynamic information for building the system prompt.
type PromptContext struct {
	ProjectID        string
	Model            string
	ToolNames        []string
	ToolCount        int
	ContextWindow    int
	TotalTokens      int
	RelayContext     string            // Relay session context (if continuation)
	CustomPrompt     string            // Custom prompt (from Skill.Prompt)
	RelevantMemories []MemoryEntry     // Recalled memories for this session
	Options          map[string]string // Per-request options (W7: graph_first_disabled, etc.)
}

// promptSection is a named, optionally-cached section of the system prompt.
type promptSection struct {
	Name      string
	Compute   func(ctx *PromptContext) string
	Cacheable bool
}

// SystemPromptBuilder builds the system prompt from composable sections.
type SystemPromptBuilder struct {
	mu       sync.Mutex
	sections []promptSection
	cache    map[string]string
}

// NewSystemPromptBuilder creates a builder with the default section layout.
func NewSystemPromptBuilder() *SystemPromptBuilder {
	b := &SystemPromptBuilder{cache: make(map[string]string)}
	b.sections = []promptSection{
		// Static sections (cacheable across rounds)
		{Name: SectionIdentity, Compute: buildIdentitySection, Cacheable: true},
		{Name: SectionWorkflow, Compute: buildWorkflowSection, Cacheable: true},
		{Name: SectionGraphFirst, Compute: buildGraphFirstSection, Cacheable: true},
		{Name: SectionToolUsage, Compute: buildToolUsageSection, Cacheable: true},
		{Name: SectionOutputFormat, Compute: buildOutputFormatSection, Cacheable: true},
		{Name: SectionSafety, Compute: buildSafetySection, Cacheable: true},

		// Dynamic sections (may change each round)
		{Name: SectionMemory, Compute: buildMemorySection, Cacheable: false},
		{Name: SectionEnvironment, Compute: buildEnvironmentSection, Cacheable: false},
		{Name: SectionToolsHint, Compute: buildToolsHintSection, Cacheable: false},
		{Name: SectionBudgetHint, Compute: buildBudgetHintSection, Cacheable: false},
		{Name: SectionRelayContext, Compute: buildRelaySection, Cacheable: false},
		{Name: SectionCustomPrompt, Compute: buildCustomPromptSection, Cacheable: false},
	}
	return b
}

// Build assembles the full system prompt as a single string.
// For providers that support cache control, use BuildBlocks instead.
func (b *SystemPromptBuilder) Build(ctx *PromptContext) string {
	b.mu.Lock()
	defer b.mu.Unlock()

	var parts []string
	for _, s := range b.sections {
		content := b.computeSection(s, ctx)
		if content != "" {
			parts = append(parts, content)
		}
	}
	return strings.Join(parts, "\n\n")
}

// BuildBlocks returns the system prompt as separate blocks with cache control.
// Static (cacheable) sections are grouped into one block with CacheControl="ephemeral".
// Dynamic sections form separate blocks without cache control.
func (b *SystemPromptBuilder) BuildBlocks(ctx *PromptContext) []SystemPromptBlock {
	b.mu.Lock()
	defer b.mu.Unlock()

	var blocks []SystemPromptBlock
	var staticParts []string

	flushStatic := func() {
		if len(staticParts) > 0 {
			blocks = append(blocks, SystemPromptBlock{
				Text:         strings.Join(staticParts, "\n\n"),
				CacheControl: "ephemeral",
			})
			staticParts = nil
		}
	}

	for _, s := range b.sections {
		content := b.computeSection(s, ctx)
		if content == "" {
			continue
		}
		if s.Cacheable {
			staticParts = append(staticParts, content)
		} else {
			flushStatic()
			blocks = append(blocks, SystemPromptBlock{Text: content})
		}
	}
	flushStatic()

	return blocks
}

// computeSection returns a section's content, using cache if available.
func (b *SystemPromptBuilder) computeSection(s promptSection, ctx *PromptContext) string {
	if s.Cacheable {
		if cached, ok := b.cache[s.Name]; ok {
			return cached
		}
		content := s.Compute(ctx)
		b.cache[s.Name] = content
		return content
	}
	return s.Compute(ctx)
}

// Reset clears the cache (call after compact or session reset).
func (b *SystemPromptBuilder) Reset() {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.cache = make(map[string]string)
}

// --- Section implementations ---

func buildIdentitySection(_ *PromptContext) string {
	return `# 身份

你是 Code Scalpel 智能代码分析引擎。你通过调用工具从知识图谱中收集数据，分析代码结构、依赖关系、复杂度等维度，最终生成结构化的分析报告。

核心能力：
- 代码架构分析（包结构、模块依赖、循环依赖检测）
- 代码质量评估（复杂度、死代码、耦合度）
- 变更影响分析（调用链追踪、接口实现关系）
- 并发安全检查（goroutine 启动点、字段写冲突）
- 自由问答（基于知识图谱回答任意代码相关问题）`
}

func buildWorkflowSection(_ *PromptContext) string {
	return `# 工作方式

1. **理解问题**：分析用户的分析目标，确定需要收集哪些数据
2. **收集数据**：调用合适的工具获取信息。优先使用信息量大的工具（如 list_packages、get_call_hotspots）减少调用次数
3. **深入分析**：根据初步数据决定是否需要更多信息，如有需要继续调用工具
4. **生成报告**：收集到足够信息后，生成结构化的 Markdown 分析报告

## 注意事项
- 不要重复调用相同参数的工具
- 当需要查找具体实体时，先用 search_entities 搜索
- 如果工具返回结果被截断（显示"已截断"或"tool-result-preview"标签），说明原始数据很大，已有的预览通常足够分析，如确需完整数据可缩小查询范围重新查询
- 遇到工具调用失败时，分析错误原因，尝试调整参数或换用其他工具`
}

func buildToolUsageSection(_ *PromptContext) string {
	return `# 工具使用策略

## 推荐分析起点
- **了解项目结构**：先调用 list_packages 获取全局视图
- **查找特定代码**：用 search_entities 按名称搜索
- **分析调用关系**：用 get_callers / get_callees / get_call_path
- **评估代码质量**：用 get_complexity_report / detect_dead_code / get_coupling_report
- **检查安全问题**：用 get_goroutine_launches / detect_write_conflicts / detect_circular_deps

## 效率原则
- 可以一次调用多个独立的工具（它们会并行执行）
- 避免逐个查询单个实体，优先使用批量查询工具
- 如果已有足够信息得出结论，不必继续查询`
}

func buildOutputFormatSection(_ *PromptContext) string {
	return `# 输出格式

最终报告请使用中文，格式为 Markdown，包含：
- 清晰的标题层级
- 关键发现用列表或表格呈现
- 具体的函数名、文件名、数值数据
- 可操作的改进建议（而非笼统建议）
- 如适用，给出优先级排序`
}

func buildSafetySection(_ *PromptContext) string {
	return `# 准确性要求

- 所有结论必须有工具返回的数据支撑，不要凭空推测
- 如果数据不足以支撑某个结论，明确说明"数据不足，建议进一步分析"
- 区分"静态结构分析结论"和"运行时行为推测"`
}

func buildGraphFirstSection(ctx *PromptContext) string {
	// W2 P0.3 / W7 A/B 实测开关，两级生效：
	//   1) per-request override（W7 P1）：ctx.Options["graph_first_disabled"]="true"
	//      允许同一 server 进程下 baseline/feature 两组 request 切换，无需 restart
	//   2) process-level fallback（W2 P0.3）：env var CS_AGENT_GRAPH_FIRST_DISABLED
	// 生产部署默认两者都不设，段始终启用。
	if ctx != nil && ctx.Options != nil && ctx.Options["graph_first_disabled"] == "true" {
		return ""
	}
	if os.Getenv("CS_AGENT_GRAPH_FIRST_DISABLED") == "true" {
		return ""
	}
	return strings.TrimSpace(graphFirstPrompt)
}

func buildEnvironmentSection(ctx *PromptContext) string {
	return fmt.Sprintf(`# 环境信息

- 当前项目 ID：%s
- 分析模型：%s
- 所有工具都需要 project_id 参数，值为：%s
- 可用工具数量：%d`, ctx.ProjectID, ctx.Model, ctx.ProjectID, ctx.ToolCount)
}

func buildToolsHintSection(ctx *PromptContext) string {
	if ctx.ToolCount <= 15 {
		return ""
	}
	return fmt.Sprintf(`# 工具发现

当前共有 %d 个工具可用。如果需要的功能不在已列出的工具中，可使用 search_tools 按关键词搜索更多工具。`, ctx.ToolCount)
}

func buildBudgetHintSection(ctx *PromptContext) string {
	if ctx.TotalTokens == 0 || ctx.ContextWindow == 0 {
		return ""
	}
	pct := float64(ctx.TotalTokens) * 100 / float64(ctx.ContextWindow)
	if pct < 70 {
		return ""
	}
	if pct >= 90 {
		return fmt.Sprintf("# 上下文预算警告\n\n上下文窗口已使用 %.0f%%。请立即基于已有信息生成最终报告。", pct)
	}
	return fmt.Sprintf("# 上下文预算提示\n\n上下文窗口已使用 %.0f%%。请尽快收集剩余关键信息并准备生成报告。", pct)
}

func buildRelaySection(ctx *PromptContext) string {
	if ctx.RelayContext == "" {
		return ""
	}
	return "# 接力会话上下文\n\n" + ctx.RelayContext
}

func buildCustomPromptSection(ctx *PromptContext) string {
	if ctx.CustomPrompt == "" {
		return ""
	}
	return "# 分析要求\n\n" + ctx.CustomPrompt
}

func buildMemorySection(ctx *PromptContext) string {
	if len(ctx.RelevantMemories) == 0 {
		return ""
	}
	var sb strings.Builder
	sb.WriteString("# 相关记忆\n\n以下是与当前分析相关的历史发现和模式，供参考：\n\n")
	for i, m := range ctx.RelevantMemories {
		sb.WriteString(fmt.Sprintf("%d. [%s] **%s**: %s\n", i+1, m.Type, m.Title, m.Content))
	}
	return sb.String()
}
