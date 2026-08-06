package bootstrap

import (
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent/tools/drawtools"
)

// engineSkills 返回 per-引擎的引擎 skill 列表（target_type=draw）。
//
// 每个引擎 skill 的职责：教 Draw Agent「在该引擎里机械地正确作图」——
// 涵盖连线拐弯、线条/字体粗细、行间距、分组/子图语法 + 该引擎的完整能力 profile。
// 它与「画什么/风格/边界」（图范式，ADR 0014 §一）正交，不描述业务意图。
//
// Config 字段用 {"engine":"<name>"} 标识所服务的绘图引擎，便于 Draw agent
// 按 engine 名从 skills 表快速定位：target_type=draw AND config->>'engine'='<name>'。
// slug 约定：draw-engine-<engine-name>。
//
// 单一事实源（202607112307-draw-engine-cheatsheet-p0）：全部引擎的 Prompt 直接
// 引用 drawtools.EngineCheatsheet(<engine>) 硬编码常量——此前六引擎 seed 与
// 硬编码各写一份，内层生成器（真正写 DSL 的 LLM 调用）只见弱版速查，双份
// 语义分叉；drawio 早已单源化（见其条目注释），本次推广到全引擎。
//
// TODO(diagram-paradigm S2): DiagramTemplate 将在此之上增加「画什么/风格/边界」层。
func engineSkills() []models.Skill {
	return []models.Skill{
		{
			Slug:          "draw-engine-mermaid",
			Name:          "Mermaid 引擎 Skill",
			Description:   "教 Draw Agent 如何在 Mermaid 引擎中机械地正确作图：图类型选型、节点/连线语法、分组、样式与常见禁忌。",
			Namespace:     models.SkillNamespaceDraw,
			Category:      models.SkillCategoryGeneration,
			TargetType:    models.SkillTargetDraw,
			ExecutionMode: models.SkillModeFreeform,
			AllowedTools:  "[]",
			Steps:         "[]",
			Prompt:        drawtools.EngineCheatsheet("mermaid"),
			Config:        `{"engine":"mermaid"}`,
			OutputFormat:  models.SkillOutputReport,
			Visibility:    models.SkillVisibilityPublic,
			Status:        models.SkillStatusActive,
			Icon:          "GitFork",
			Color:         "emerald",
		},
		{
			Slug:          "draw-engine-plantuml",
			Name:          "PlantUML 引擎 Skill",
			Description:   "教 Draw Agent 如何在 PlantUML 引擎中机械地正确作图：@start/@end 界定、泳道活动图、skinparam 样式、图类型选型。",
			Namespace:     models.SkillNamespaceDraw,
			Category:      models.SkillCategoryGeneration,
			TargetType:    models.SkillTargetDraw,
			ExecutionMode: models.SkillModeFreeform,
			AllowedTools:  "[]",
			Steps:         "[]",
			Prompt:        drawtools.EngineCheatsheet("plantuml"),
			Config:        `{"engine":"plantuml"}`,
			OutputFormat:  models.SkillOutputReport,
			Visibility:    models.SkillVisibilityPublic,
			Status:        models.SkillStatusActive,
			Icon:          "Network",
			Color:         "amber",
		},
		{
			Slug:          "draw-engine-graphviz",
			Name:          "Graphviz 引擎 Skill",
			Description:   "教 Draw Agent 如何在 Graphviz DOT 语言中机械地正确作图：rankdir/rank、形状/颜色/线条、subgraph cluster、布局引擎选型。",
			Namespace:     models.SkillNamespaceDraw,
			Category:      models.SkillCategoryGeneration,
			TargetType:    models.SkillTargetDraw,
			ExecutionMode: models.SkillModeFreeform,
			AllowedTools:  "[]",
			Steps:         "[]",
			Prompt:        drawtools.EngineCheatsheet("graphviz"),
			Config:        `{"engine":"graphviz"}`,
			OutputFormat:  models.SkillOutputReport,
			Visibility:    models.SkillVisibilityPublic,
			Status:        models.SkillStatusActive,
			Icon:          "Share2",
			Color:         "blue",
		},
		{
			Slug:          "draw-engine-d2",
			Name:          "D2 引擎 Skill",
			Description:   "教 Draw Agent 如何在 D2 引擎中机械地正确作图：基础声明、形状/样式/连线、容器（container）分组、方向与序列图。",
			Namespace:     models.SkillNamespaceDraw,
			Category:      models.SkillCategoryGeneration,
			TargetType:    models.SkillTargetDraw,
			ExecutionMode: models.SkillModeFreeform,
			AllowedTools:  "[]",
			Steps:         "[]",
			Prompt:        drawtools.EngineCheatsheet("d2"),
			Config:        `{"engine":"d2"}`,
			OutputFormat:  models.SkillOutputReport,
			Visibility:    models.SkillVisibilityPublic,
			Status:        models.SkillStatusActive,
			Icon:          "Box",
			Color:         "violet",
		},
		{
			Slug:          "draw-engine-markmap",
			Name:          "Markmap 引擎 Skill",
			Description:   "教 Draw Agent 如何用 Markmap 把普通 Markdown 渲染成可缩放思维导图：标题层级即主干、列表即分支、节点短文案与行内 Markdown。",
			Namespace:     models.SkillNamespaceDraw,
			Category:      models.SkillCategoryGeneration,
			TargetType:    models.SkillTargetDraw,
			ExecutionMode: models.SkillModeFreeform,
			AllowedTools:  "[]",
			Steps:         "[]",
			Prompt:        drawtools.EngineCheatsheet("markmap"),
			Config:        `{"engine":"markmap"}`,
			OutputFormat:  models.SkillOutputReport,
			Visibility:    models.SkillVisibilityPublic,
			Status:        models.SkillStatusActive,
			Icon:          "Workflow",
			Color:         "teal",
		},
		{
			Slug:          "draw-engine-excalidraw",
			Name:          "Excalidraw 引擎 Skill",
			Description:   "教 Draw Agent 如何在 Excalidraw 骨架格式中机械地正确作图：元素类型、坐标/尺寸规划、箭头 id 绑定、配色最佳实践。",
			Namespace:     models.SkillNamespaceDraw,
			Category:      models.SkillCategoryGeneration,
			TargetType:    models.SkillTargetDraw,
			ExecutionMode: models.SkillModeFreeform,
			AllowedTools:  "[]",
			Steps:         "[]",
			Prompt:        drawtools.EngineCheatsheet("excalidraw"),
			Config:        `{"engine":"excalidraw"}`,
			OutputFormat:  models.SkillOutputReport,
			Visibility:    models.SkillVisibilityPublic,
			Status:        models.SkillStatusActive,
			Icon:          "PenTool",
			Color:         "purple",
		},
		{
			Slug:        "draw-engine-drawio",
			Name:        "Draw.io 引擎 Skill",
			Description: "教 Draw Agent 直接生成带坐标的 drawio mxXML：规划流程、容器坐标数学、样式字典、输出预算与校验修复协议。",
			Namespace:   models.SkillNamespaceDraw,
			Category:    models.SkillCategoryGeneration,
			TargetType:  models.SkillTargetDraw,
			// 单一事实源：prompt 直接取 drawtools 的硬编码 cheatsheet 常量。
			// drawio 生成只有 direct 一条路（用户裁决铲除了 ir_graphviz 模式）；
			// seed 与 fallback 若各写一份必然语义分叉——历史上 seed 曾写成 IR
			// 语义、靠加载层绕过掩盖，禁止重演。
			ExecutionMode: models.SkillModeFreeform,
			AllowedTools:  "[]",
			Steps:         "[]",
			Prompt:        drawtools.EngineCheatsheet("drawio"),
			Config:        `{"engine":"drawio"}`,
			OutputFormat:  models.SkillOutputReport,
			Visibility:    models.SkillVisibilityPublic,
			Status:        models.SkillStatusActive,
			Icon:          "LayoutTemplate",
			Color:         "sky",
		},
	}
}
