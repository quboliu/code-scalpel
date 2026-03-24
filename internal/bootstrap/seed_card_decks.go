package bootstrap

import (
	"encoding/json"
	"log/slog"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// strategyStepJSON is a helper for serializing strategy steps.
type strategyStepJSON struct {
	ToolName     string `json:"tool_name"`
	Description  string `json:"description"`
	ArgsTemplate string `json:"args_template"`
}

// EnsureSystemCardDecks seeds the builtin analysis and generation card decks.
func EnsureSystemCardDecks(db *gorm.DB) error {
	// Archive old auto-generated gen-* decks (from previous one-template-per-deck logic)
	db.Model(&models.CardDeck{}).
		Where("slug LIKE ? AND visibility = ? AND slug NOT IN ?",
			"gen-%", models.CardDeckVisibilitySystem, []string{"gen-document", "gen-diagram"}).
		Update("status", models.CardDeckStatusArchived)

	decks := builtinCardDecks()

	for _, deck := range decks {
		var existing models.CardDeck
		err := db.Where("slug = ?", deck.Slug).First(&existing).Error
		if err == nil {
			continue // already exists
		}
		if err := db.Create(&deck).Error; err != nil {
			slog.Warn("Failed to seed card deck", "slug", deck.Slug, "error", err)
			continue
		}
		slog.Info("Seeded card deck", "slug", deck.Slug, "category", deck.Category)
	}

	return nil
}

func mustJSON(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}

func builtinCardDecks() []models.CardDeck {
	return []models.CardDeck{
		{
			Slug:        "architecture_review",
			Name:        "架构审查",
			Description: "全面审查项目架构：循环依赖、耦合度、复杂度、死代码、调用热点",
			Category:    models.CardDeckCategoryAnalysis,
			ExecutionMode: models.CardDeckModeStrategy,
			AllowedTools: mustJSON([]string{"list_packages", "detect_circular_deps", "get_coupling_report", "get_complexity_report", "detect_dead_code", "get_call_hotspots"}),
			Steps: mustJSON([]strategyStepJSON{
				{ToolName: "list_packages", Description: "获取项目包结构总览", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
				{ToolName: "detect_circular_deps", Description: "检测循环依赖", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
				{ToolName: "get_coupling_report", Description: "分析模块耦合度", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
				{ToolName: "get_complexity_report", Description: "识别高复杂度函数", ArgsTemplate: `{"project_id":"{{project_id}}","min_complexity":10,"limit":30}`},
				{ToolName: "detect_dead_code", Description: "检测死代码", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
				{ToolName: "get_call_hotspots", Description: "找出调用热点", ArgsTemplate: `{"project_id":"{{project_id}}","limit":20}`},
			}),
			SynthesisPrompt: `你是一位资深软件架构师。请根据以上分析数据，生成一份结构化的架构审查报告，包含：
1. 项目结构概览（包数量、主要模块）
2. 循环依赖问题（严重程度、影响范围、修复建议）
3. 耦合度分析（高耦合模块、解耦建议）
4. 复杂度热点（高复杂度函数、重构建议）
5. 死代码清理建议
6. 调用热点及性能风险
7. 总体架构健康评分（1-10）和改进优先级

请使用 Markdown 格式输出。`,
			OutputFormat: models.CardDeckOutputReport,
			Visibility:   models.CardDeckVisibilitySystem,
			Status:       models.CardDeckStatusActive,
			Icon:         "LayoutDashboard",
			Color:        "blue",
		},
		{
			Slug:        "change_impact",
			Name:        "变更影响分析",
			Description: "评估代码变更的影响范围：调用链、接口实现、数据流",
			Category:    models.CardDeckCategoryAnalysis,
			ExecutionMode: models.CardDeckModeStrategy,
			AllowedTools: mustJSON([]string{"list_packages", "get_call_hotspots", "get_coupling_report", "detect_write_conflicts"}),
			Steps: mustJSON([]strategyStepJSON{
				{ToolName: "list_packages", Description: "获取项目包结构总览", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
				{ToolName: "get_call_hotspots", Description: "识别高频调用函数", ArgsTemplate: `{"project_id":"{{project_id}}","limit":20}`},
				{ToolName: "get_coupling_report", Description: "分析模块耦合关系", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
				{ToolName: "detect_write_conflicts", Description: "检测数据写冲突", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			}),
			SynthesisPrompt: `你是一位变更影响分析专家。请根据以上分析数据，生成一份变更影响评估报告，包含：
1. 项目核心模块识别
2. 高影响变更区域（修改这些区域需要格外谨慎）
3. 模块间依赖关系和变更传播路径
4. 数据写冲突风险区域
5. 变更建议和风险评分

请使用 Markdown 格式输出。`,
			OutputFormat: models.CardDeckOutputReport,
			Visibility:   models.CardDeckVisibilitySystem,
			Status:       models.CardDeckStatusActive,
			Icon:         "GitBranch",
			Color:        "amber",
		},
		{
			Slug:        "onboarding",
			Name:        "新人导读",
			Description: "新人导读：项目结构、核心模块、入口函数、关键接口",
			Category:    models.CardDeckCategoryAnalysis,
			ExecutionMode: models.CardDeckModeStrategy,
			AllowedTools: mustJSON([]string{"list_packages", "get_call_hotspots", "get_coupling_report"}),
			Steps: mustJSON([]strategyStepJSON{
				{ToolName: "list_packages", Description: "获取项目包结构总览", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
				{ToolName: "get_call_hotspots", Description: "找出核心函数（被调用最多）", ArgsTemplate: `{"project_id":"{{project_id}}","limit":15}`},
				{ToolName: "get_coupling_report", Description: "理解模块关系", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			}),
			SynthesisPrompt: `你是一位技术导师，正在帮助新加入团队的工程师了解项目。请根据以上分析数据，生成一份新人导读文档，包含：
1. 项目整体架构概览
2. 核心模块功能说明（每个包的职责）
3. 关键入口函数和调用关系
4. 模块间依赖关系（哪些模块最重要）
5. 推荐的代码阅读顺序
6. 重点关注的文件和函数

请使用通俗易懂的语言，用 Markdown 格式输出。`,
			OutputFormat: models.CardDeckOutputReport,
			Visibility:   models.CardDeckVisibilitySystem,
			Status:       models.CardDeckStatusActive,
			Icon:         "BookOpen",
			Color:        "green",
		},
		{
			Slug:        "security_scan",
			Name:        "并发安全检查",
			Description: "并发安全与依赖结构检查：goroutine 启动点、字段写冲突、循环依赖、高复杂度函数",
			Category:    models.CardDeckCategoryAnalysis,
			ExecutionMode: models.CardDeckModeStrategy,
			AllowedTools: mustJSON([]string{"list_packages", "get_goroutine_launches", "detect_write_conflicts", "detect_circular_deps", "get_complexity_report"}),
			Steps: mustJSON([]strategyStepJSON{
				{ToolName: "list_packages", Description: "获取项目包结构总览", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
				{ToolName: "get_goroutine_launches", Description: "分析 goroutine 启动点", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
				{ToolName: "detect_write_conflicts", Description: "检测并发写冲突", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
				{ToolName: "detect_circular_deps", Description: "检测循环依赖（死锁风险）", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
				{ToolName: "get_complexity_report", Description: "高复杂度函数（安全隐患集中区）", ArgsTemplate: `{"project_id":"{{project_id}}","min_complexity":15,"limit":20}`},
			}),
			SynthesisPrompt: `你是一位并发安全分析专家。请根据以上分析数据，生成一份并发安全与依赖结构检查报告，包含：
1. 并发模式总览（goroutine 启动数量、分布位置、启动模式）
2. 字段写冲突风险（被多个函数写入的字段、潜在数据竞争）
3. 循环依赖分析（依赖环路径、潜在初始化死锁风险）
4. 高复杂度函数（复杂逻辑更容易隐藏并发 bug）
5. 风险等级评估（高/中/低）
6. 修复优先级建议

重要提示：本报告基于静态代码结构分析，不涵盖运行时数据竞争检测（需 go race detector）、
mutex/channel 死锁分析、注入漏洞检测等动态安全问题。

请使用 Markdown 格式输出，对高风险项用 ⚠️ 标注。`,
			OutputFormat: models.CardDeckOutputReport,
			Visibility:   models.CardDeckVisibilitySystem,
			Status:       models.CardDeckStatusActive,
			Icon:         "Shield",
			Color:        "red",
		},
		{
			Slug:        "performance_audit",
			Name:        "结构复杂度分析",
			Description: "结构复杂度与调用热点分析：识别高频调用函数、高圈复杂度函数、模块耦合度和并发模式",
			Category:    models.CardDeckCategoryAnalysis,
			ExecutionMode: models.CardDeckModeStrategy,
			AllowedTools: mustJSON([]string{"list_packages", "get_call_hotspots", "get_complexity_report", "get_coupling_report", "get_goroutine_launches"}),
			Steps: mustJSON([]strategyStepJSON{
				{ToolName: "list_packages", Description: "获取项目包结构总览", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
				{ToolName: "get_call_hotspots", Description: "找出调用热点函数", ArgsTemplate: `{"project_id":"{{project_id}}","limit":25}`},
				{ToolName: "get_complexity_report", Description: "识别高复杂度函数", ArgsTemplate: `{"project_id":"{{project_id}}","min_complexity":8,"limit":30}`},
				{ToolName: "get_coupling_report", Description: "分析模块耦合度（性能瓶颈）", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
				{ToolName: "get_goroutine_launches", Description: "分析并发模式", ArgsTemplate: `{"project_id":"{{project_id}}"}`},
			}),
			SynthesisPrompt: `你是一位代码结构分析专家。请根据以上分析数据，生成一份结构复杂度与调用热点分析报告，包含：
1. 调用热点分析（被调用最多的函数、这些函数的重要性和潜在瓶颈）
2. 复杂度热点（高圈复杂度函数、重构建议）
3. 模块耦合分析（高耦合模块对变更和测试的影响）
4. 并发模式分析（goroutine 启动点分布和模式合理性）
5. 结构优化优先级建议（投入产出比最高的重构点）
6. 总体结构健康评分（1-10）

注意：本报告基于静态代码结构分析，不代表运行时性能表现。实际性能瓶颈需通过 pprof 等工具验证。

请使用 Markdown 格式输出，包含具体的函数名和建议。`,
			OutputFormat: models.CardDeckOutputReport,
			Visibility:   models.CardDeckVisibilitySystem,
			Status:       models.CardDeckStatusActive,
			Icon:         "Gauge",
			Color:        "purple",
		},
		// --- Generation Workflow Decks ---
		{
			Slug:          "gen-document",
			Name:          "文档生成工作流",
			Description:   "从代码分析图谱生成文档：加载分析快照 → 检索源码证据 → 基于模板生成 → 保存产物。运行时选择模板和填写生成目标。",
			Category:      models.CardDeckCategoryGeneration,
			ExecutionMode: models.CardDeckModeStrategy,
			AllowedTools:  mustJSON([]string{"load_graph_insights", "retrieve_evidence", "generate_with_template", "persist_artifact"}),
			Steps: mustJSON([]strategyStepJSON{
				{ToolName: "load_graph_insights", Description: "加载图分析快照", ArgsTemplate: `{"project_id":"{{project_id}}","source_job_id":"{{source_job_id}}"}`},
				{ToolName: "retrieve_evidence", Description: "检索源码证据", ArgsTemplate: `{"project_id":"{{project_id}}","source_job_id":"{{source_job_id}}","max_files":4}`},
				{ToolName: "generate_with_template", Description: "基于模板生成文档", ArgsTemplate: `{"project_id":"{{project_id}}","template_id":"{{template_id}}","template_version_id":"{{template_version_id}}","goal":"{{goal}}","output_language":"{{output_language}}","source_job_id":"{{source_job_id}}"}`},
				{ToolName: "persist_artifact", Description: "保存生成产物", ArgsTemplate: `{"session_id":"{{session_id}}","project_id":"{{project_id}}"}`},
			}),
			OutputFormat: models.CardDeckOutputArtifact,
			Visibility:   models.CardDeckVisibilitySystem,
			Status:       models.CardDeckStatusActive,
			Icon:         "FileText",
			Color:        "emerald",
		},
		{
			Slug:          "gen-diagram",
			Name:          "图表生成工作流",
			Description:   "从代码结构生成架构图、流程图等可视化图表。运行时选择图表模板和填写生成目标。",
			Category:      models.CardDeckCategoryGeneration,
			ExecutionMode: models.CardDeckModeStrategy,
			AllowedTools:  mustJSON([]string{"load_graph_insights", "retrieve_evidence", "generate_with_template", "persist_artifact"}),
			Steps: mustJSON([]strategyStepJSON{
				{ToolName: "load_graph_insights", Description: "加载图分析快照", ArgsTemplate: `{"project_id":"{{project_id}}","source_job_id":"{{source_job_id}}"}`},
				{ToolName: "retrieve_evidence", Description: "检索源码证据", ArgsTemplate: `{"project_id":"{{project_id}}","source_job_id":"{{source_job_id}}","max_files":4}`},
				{ToolName: "generate_with_template", Description: "基于图表模板生成图表", ArgsTemplate: `{"project_id":"{{project_id}}","template_id":"{{template_id}}","template_version_id":"{{template_version_id}}","goal":"{{goal}}","output_language":"{{output_language}}","source_job_id":"{{source_job_id}}"}`},
				{ToolName: "persist_artifact", Description: "保存生成产物", ArgsTemplate: `{"session_id":"{{session_id}}","project_id":"{{project_id}}"}`},
			}),
			OutputFormat: models.CardDeckOutputArtifact,
			Visibility:   models.CardDeckVisibilitySystem,
			Status:       models.CardDeckStatusActive,
			Icon:         "PieChart",
			Color:        "violet",
		},
	}
}
