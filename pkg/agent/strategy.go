package agent

import "fmt"

// Strategy defines a predefined multi-step analysis plan.
type Strategy struct {
	Name        string
	Description string
	// Steps is an ordered list of tool calls to execute.
	// The planner uses these as guidance; it may add, skip or reorder
	// steps based on intermediate results.
	Steps []StrategyStep
	// SynthesisPrompt is appended to the synthesizer system prompt.
	SynthesisPrompt string
}

// StrategyStep is one planned tool invocation in a strategy.
type StrategyStep struct {
	ToolName    string
	Description string
	// ArgsTemplate is a JSON template; {{project_id}} is replaced at runtime.
	ArgsTemplate string
}

// builtinStrategies maps strategy slug to definition.
var builtinStrategies = map[string]*Strategy{
	"architecture_review": architectureReviewStrategy(),
	"change_impact":       changeImpactStrategy(),
	"onboarding":          onboardingStrategy(),
	"security_scan":       securityScanStrategy(),
	"performance_audit":   performanceAuditStrategy(),
}

// GetStrategy returns a builtin strategy by name, or an error.
func GetStrategy(name string) (*Strategy, error) {
	s, ok := builtinStrategies[name]
	if !ok {
		return nil, fmt.Errorf("unknown strategy: %s (available: %v)", name, ListStrategies())
	}
	return s, nil
}

// ListStrategies returns the names of all available strategies.
func ListStrategies() []string {
	return []string{"architecture_review", "change_impact", "onboarding", "security_scan", "performance_audit"}
}

func architectureReviewStrategy() *Strategy {
	return &Strategy{
		Name:        "architecture_review",
		Description: "全面审查项目架构：循环依赖、耦合度、复杂度、死代码、调用热点",
		Steps: []StrategyStep{
			{ToolName: "list_packages", Description: "获取项目包结构总览", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "detect_circular_deps", Description: "检测循环依赖", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "get_coupling_report", Description: "分析模块耦合度", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "get_complexity_report", Description: "识别高复杂度函数", ArgsTemplate: `{"project_id":"{{project_id}}","min_complexity":10,"limit":30}`},
			{ToolName: "detect_dead_code", Description: "检测死代码", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "get_call_hotspots", Description: "找出调用热点", ArgsTemplate: `{"project_id":"{{project_id}}","limit":20}`},
		},
		SynthesisPrompt: `你是一位资深软件架构师。请根据以上分析数据，生成一份结构化的架构审查报告，包含：
1. 项目结构概览（包数量、主要模块）
2. 循环依赖问题（严重程度、影响范围、修复建议）
3. 耦合度分析（高耦合模块、解耦建议）
4. 复杂度热点（高复杂度函数、重构建议）
5. 死代码清理建议
6. 调用热点及性能风险
7. 总体架构健康评分（1-10）和改进优先级

请使用 Markdown 格式输出。`,
	}
}

func changeImpactStrategy() *Strategy {
	return &Strategy{
		Name:        "change_impact",
		Description: "评估代码变更的影响范围：调用链、接口实现、数据流",
		Steps: []StrategyStep{
			{ToolName: "list_packages", Description: "获取项目包结构总览", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "get_call_hotspots", Description: "识别高频调用函数", ArgsTemplate: `{"project_id":"{{project_id}}","limit":20}`},
			{ToolName: "get_coupling_report", Description: "分析模块耦合关系", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "detect_write_conflicts", Description: "检测数据写冲突", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
		},
		SynthesisPrompt: `你是一位变更影响分析专家。请根据以上分析数据，生成一份变更影响评估报告，包含：
1. 项目核心模块识别
2. 高影响变更区域（修改这些区域需要格外谨慎）
3. 模块间依赖关系和变更传播路径
4. 数据写冲突风险区域
5. 变更建议和风险评分

请使用 Markdown 格式输出。`,
	}
}

func onboardingStrategy() *Strategy {
	return &Strategy{
		Name:        "onboarding",
		Description: "新人导读：项目结构、核心模块、入口函数、关键接口",
		Steps: []StrategyStep{
			{ToolName: "list_packages", Description: "获取项目包结构总览", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "get_call_hotspots", Description: "找出核心函数（被调用最多）", ArgsTemplate: `{"project_id":"{{project_id}}","limit":15}`},
			{ToolName: "get_coupling_report", Description: "理解模块关系", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
		},
		SynthesisPrompt: `你是一位技术导师，正在帮助新加入团队的工程师了解项目。请根据以上分析数据，生成一份新人导读文档，包含：
1. 项目整体架构概览
2. 核心模块功能说明（每个包的职责）
3. 关键入口函数和调用关系
4. 模块间依赖关系（哪些模块最重要）
5. 推荐的代码阅读顺序
6. 重点关注的文件和函数

请使用通俗易懂的语言，用 Markdown 格式输出。`,
	}
}

func securityScanStrategy() *Strategy {
	return &Strategy{
		Name:        "security_scan",
		Description: "安全扫描：并发安全、数据竞争、写冲突、循环依赖风险",
		Steps: []StrategyStep{
			{ToolName: "list_packages", Description: "获取项目包结构总览", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "get_goroutine_launches", Description: "分析 goroutine 启动点", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "detect_write_conflicts", Description: "检测并发写冲突", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "detect_circular_deps", Description: "检测循环依赖（死锁风险）", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "get_complexity_report", Description: "高复杂度函数（安全隐患集中区）", ArgsTemplate: `{"project_id":"{{project_id}}","min_complexity":15,"limit":20}`},
		},
		SynthesisPrompt: `你是一位安全审计专家。请根据以上分析数据，生成一份安全扫描报告，包含：
1. 并发安全总览（goroutine 启动数量、模式）
2. 数据竞争风险（写冲突的字段和函数、严重程度）
3. 循环依赖导致的死锁风险
4. 高复杂度函数中的安全隐患
5. 安全风险等级评估（高/中/低）
6. 修复优先级建议

请使用 Markdown 格式输出，对高风险项用 ⚠️ 标注。`,
	}
}

func performanceAuditStrategy() *Strategy {
	return &Strategy{
		Name:        "performance_audit",
		Description: "性能审计：调用热点、高复杂度、耦合度、并发模式",
		Steps: []StrategyStep{
			{ToolName: "list_packages", Description: "获取项目包结构总览", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "get_call_hotspots", Description: "找出调用热点函数", ArgsTemplate: `{"project_id":"{{project_id}}","limit":25}`},
			{ToolName: "get_complexity_report", Description: "识别高复杂度函数", ArgsTemplate: `{"project_id":"{{project_id}}","min_complexity":8,"limit":30}`},
			{ToolName: "get_coupling_report", Description: "分析模块耦合度（性能瓶颈）", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			{ToolName: "get_goroutine_launches", Description: "分析并发模式", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
		},
		SynthesisPrompt: `你是一位性能优化专家。请根据以上分析数据，生成一份性能审计报告，包含：
1. 调用热点分析（被调用最多的函数、潜在瓶颈）
2. 复杂度热点（高圈复杂度函数、优化建议）
3. 模块耦合对性能的影响
4. 并发模式分析（goroutine 使用是否合理）
5. 性能优化优先级建议（投入产出比最高的优化点）
6. 总体性能健康评分（1-10）

请使用 Markdown 格式输出，包含具体的函数名和建议。`,
	}
}
