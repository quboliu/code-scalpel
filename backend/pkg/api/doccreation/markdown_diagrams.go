package doccreation

import (
	"fmt"
	"strings"
)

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
