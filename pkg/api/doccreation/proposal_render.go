package doccreation

import (
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const docCreationRuleStub = "这是 Doc Creation MVP 生成的可审查草稿占位。后续 agent 接入后，这里会替换为带来源证据、推理过程与结构化 patch 的正式内容。"

func renderProposalSectionMarkdown(plan *models.DocCreationPlan, diagramRefs []diagramReference) string {
	goal := strings.TrimSpace(plan.Goal)
	if goal == "" {
		goal = "修改建议"
	}
	sourceScope := renderSourceScope(plan, diagramRefs)
	sectionBody := docCreationRuleStub
	return "## " + goal + "\n\n" + sectionBody + renderDiagramBlocksMarkdown(diagramRefs) + sourceScope
}

func renderProposalPreview(plan *models.DocCreationPlan, doc *models.Document, operation string, diagramRefs []diagramReference) string {
	goal := strings.TrimSpace(plan.Goal)
	if goal == "" {
		goal = "未命名创作目标"
	}
	title := strings.TrimSpace(doc.Title)
	if title == "" {
		title = titleFromGoal(goal)
	}
	sourceScope := renderSourceScope(plan, diagramRefs)

	switch operation {
	case models.DocumentProposalOpAppendSection:
		base := strings.TrimSpace(doc.Markdown)
		if base == "" {
			base = "# " + title
		}
		return base + "\n\n" + renderProposalSectionMarkdown(plan, diagramRefs)
	case models.DocumentProposalOpReplaceSection:
		base := strings.TrimSpace(doc.Markdown)
		if base == "" {
			base = "# " + title
		}
		sectionMarkdown := renderProposalSectionMarkdown(plan, diagramRefs)
		if replaced, ok := replaceMarkdownSection(base, goal, sectionMarkdown); ok {
			return replaced
		}
		return base + "\n\n" + sectionMarkdown
	default:
		return "# " + title + "\n\n" +
			"## 创作目标\n\n" + goal + "\n\n" +
			"## 草稿正文\n\n" + docCreationRuleStub + "\n\n" +
			strings.TrimSpace(renderDiagramBlocksMarkdown(diagramRefs)) + "\n\n" +
			"## 证据与过程\n\n- MVP 阶段尚未接入联网搜索或代码检索；本建议只基于用户 prompt 与当前计划生成。" +
			sourceScope
	}
}

func renderSourceScope(plan *models.DocCreationPlan, diagramRefs []diagramReference) string {
	lines := []string{}
	sourceProjectIDs := storedStringArray(plan.SourceProjectIDs)
	if len(sourceProjectIDs) > 0 {
		lines = append(lines, fmt.Sprintf("- 已选择 %d 个项目作为生成来源。", len(sourceProjectIDs)))
	}
	if len(diagramRefs) > 0 {
		lines = append(lines, fmt.Sprintf("- 已选择 %d 个图表模板作为图表格式参考。", len(diagramRefs)))
	}
	if len(lines) == 0 {
		return ""
	}
	return "\n\n## 来源范围\n\n" + strings.Join(lines, "\n")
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
