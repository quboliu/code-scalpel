package doccreation

import (
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const docCreationRuleStub = "这是 Doc Creation MVP 生成的可审查草稿占位。后续 agent 接入后，这里会替换为带来源证据、推理过程与结构化 patch 的正式内容。"

func renderProposalSectionMarkdown(plan *models.DocCreationPlan, template *templateVersionRecord, diagramRefs []diagramReference) string {
	goal := strings.TrimSpace(plan.Goal)
	if goal == "" {
		goal = "修改建议"
	}
	title := titleFromGoal(goal)
	sourceScope := renderSourceScope(plan, template, diagramRefs)
	sectionBody := docCreationRuleStub
	if templateBody := renderTemplateMarkdown(template, title, goal, len(storedStringArray(plan.SourceProjectIDs)), len(diagramRefs)); templateBody != "" {
		sectionBody = templateBody
	}
	return "## " + goal + "\n\n" + sectionBody + renderDiagramBlocksMarkdown(diagramRefs) + sourceScope
}

func renderProposalPreview(plan *models.DocCreationPlan, doc *models.Document, operation string, template *templateVersionRecord, diagramRefs []diagramReference) string {
	goal := strings.TrimSpace(plan.Goal)
	if goal == "" {
		goal = "未命名创作目标"
	}
	title := strings.TrimSpace(doc.Title)
	if title == "" {
		title = titleFromGoal(goal)
	}
	sourceScope := renderSourceScope(plan, template, diagramRefs)

	templateBody := renderTemplateMarkdown(template, title, goal, len(storedStringArray(plan.SourceProjectIDs)), len(diagramRefs))
	switch operation {
	case models.DocumentProposalOpAppendSection:
		base := strings.TrimSpace(doc.Markdown)
		if base == "" {
			base = "# " + title
		}
		return base + "\n\n" + renderProposalSectionMarkdown(plan, template, diagramRefs)
	case models.DocumentProposalOpReplaceSection:
		base := strings.TrimSpace(doc.Markdown)
		if base == "" {
			base = "# " + title
		}
		sectionMarkdown := renderProposalSectionMarkdown(plan, template, diagramRefs)
		if replaced, ok := replaceMarkdownSection(base, goal, sectionMarkdown); ok {
			return replaced
		}
		return base + "\n\n" + sectionMarkdown
	default:
		if templateBody != "" {
			return templateBody + renderDiagramBlocksMarkdown(diagramRefs) + "\n\n" +
				"## 生成上下文\n\n- 创作目标：" + goal + sourceScope
		}
		return "# " + title + "\n\n" +
			"## 创作目标\n\n" + goal + "\n\n" +
			"## 草稿正文\n\n" + docCreationRuleStub + "\n\n" +
			strings.TrimSpace(renderDiagramBlocksMarkdown(diagramRefs)) + "\n\n" +
			"## 证据与过程\n\n- MVP 阶段尚未接入联网搜索或代码检索；本建议只基于用户 prompt 与当前计划生成。" +
			sourceScope
	}
}

func renderTemplateMarkdown(template *templateVersionRecord, title, goal string, sourceProjectCount, diagramTemplateCount int) string {
	if template == nil {
		return ""
	}
	body := strings.TrimSpace(template.BodyMarkdown)
	if body == "" {
		return ""
	}
	replacements := map[string]string{
		"title":                  title,
		"goal":                   goal,
		"source_project_count":   fmt.Sprintf("%d", sourceProjectCount),
		"diagram_template_count": fmt.Sprintf("%d", diagramTemplateCount),
	}
	for key, value := range replacements {
		body = strings.ReplaceAll(body, "{{"+key+"}}", value)
		body = strings.ReplaceAll(body, "{{ "+key+" }}", value)
	}
	if !strings.HasPrefix(body, "#") {
		body = "# " + title + "\n\n" + body
	}
	return body
}

func renderSourceScope(plan *models.DocCreationPlan, template *templateVersionRecord, diagramRefs []diagramReference) string {
	lines := []string{}
	sourceProjectIDs := storedStringArray(plan.SourceProjectIDs)
	if len(sourceProjectIDs) > 0 {
		lines = append(lines, fmt.Sprintf("- 已选择 %d 个项目作为生成来源。", len(sourceProjectIDs)))
	}
	if template != nil {
		templateName := strings.TrimSpace(template.TemplateName)
		if templateName == "" {
			templateName = template.TemplateSlug
		}
		lines = append(lines, fmt.Sprintf("- 文档模板：%s v%d。", templateName, template.VersionNo))
	}
	if len(diagramRefs) > 0 {
		lines = append(lines, fmt.Sprintf("- 已选择 %d 个图表模板作为图表格式参考。", len(diagramRefs)))
	}
	if len(lines) == 0 {
		return ""
	}
	return "\n\n## 来源范围\n\n" + strings.Join(lines, "\n")
}

func ensureDiagramBlocksInMarkdown(markdown string, diagramRefs []diagramReference) string {
	if len(diagramRefs) == 0 {
		return markdown
	}
	if strings.Contains(markdown, "workbench-doc-diagram:") {
		return markdown
	}
	return strings.TrimSpace(markdown) + renderDiagramBlocksMarkdown(diagramRefs)
}

func renderDiagramBlocksMarkdown(diagramRefs []diagramReference) string {
	if len(diagramRefs) == 0 {
		return ""
	}
	sections := make([]string, 0, len(diagramRefs)+1)
	sections = append(sections, "## 图表草案")
	for index, ref := range diagramRefs {
		title := strings.TrimSpace(ref.Name)
		if title == "" {
			title = fmt.Sprintf("图表 %d", index+1)
		}
		engine := markdownDiagramEngine(ref.Engine)
		source := strings.TrimSpace(ref.Source)
		sections = append(sections, fmt.Sprintf("### %s\n\n<!-- workbench-doc-diagram: %s -->\n```%s\n%s\n```\n\n> 来源图表模板：%s", title, ref.ID, engine, source, ref.ID))
	}
	return "\n\n" + strings.Join(sections, "\n\n")
}

func markdownDiagramEngine(engine string) string {
	engine = strings.ToLower(strings.TrimSpace(engine))
	if allowedDiagramEngine(engine) {
		return engine
	}
	return "mermaid"
}

func allowedDiagramEngine(engine string) bool {
	switch strings.ToLower(strings.TrimSpace(engine)) {
	case "mermaid", "plantuml", "graphviz", "d2", "markmap", "excalidraw", "drawio":
		return true
	default:
		return false
	}
}

func proposalSummary(plan *models.DocCreationPlan, operation string) string {
	switch operation {
	case models.DocumentProposalOpAppendSection:
		return "追加章节：" + plan.Goal
	case models.DocumentProposalOpReplaceSection:
		return "替换章节：" + plan.Goal
	default:
		return "生成文档草稿：" + plan.Goal
	}
}

func titleFromGoal(goal string) string {
	goal = strings.TrimSpace(goal)
	if goal == "" {
		return "无标题文档"
	}
	goal = strings.ReplaceAll(goal, "\n", " ")
	return truncateString(goal, 60)
}
