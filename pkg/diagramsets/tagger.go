package diagramsets

import (
	"regexp"
	"strings"
)

// HeuristicTags produces a small, rule-based tag set for one diagram, suitable
// for the auto namespace. The intent is "always-on baseline" — even before any
// LLM tagger runs, a freshly inserted diagram still becomes searchable by its
// chart type and engine. LLM-based auto-tagging (when wired) can layer on top.
//
// Two kinds of tags are produced:
//
//  1. the engine itself ("mermaid", "drawio", …)
//  2. a chart-type tag inferred from the first non-blank line of source
//     (e.g. mermaid's "flowchart", plantuml's "sequence", graphviz's "directed")
//
// All returned tags are lowercase, deduplicated, and stable for the same input.
func HeuristicTags(engine, source string) []string {
	engine = strings.ToLower(strings.TrimSpace(engine))
	out := []string{engine}
	if ct := detectChartType(engine, source); ct != "" {
		out = append(out, ct)
	}
	return dedupTags(out)
}

var (
	mermaidChartRe = regexp.MustCompile(`(?m)^\s*(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|journey|gantt|pie|gitGraph|mindmap|timeline|quadrantChart|sankey-beta|requirementDiagram|c4Context|c4Component|c4Container|c4Dynamic|c4Deployment)\b`)
)

func detectChartType(engine, source string) string {
	switch engine {
	case "mermaid":
		if m := mermaidChartRe.FindStringSubmatch(source); m != nil {
			t := strings.ToLower(m[1])
			// Normalise a few aliases for retrievability:
			switch t {
			case "graph":
				return "flowchart"
			case "statediagram", "statediagram-v2":
				return "state"
			case "sequencediagram":
				return "sequence"
			case "classdiagram":
				return "class"
			case "erdiagram":
				return "er"
			case "requirementdiagram":
				return "requirement"
			}
			return t
		}
	case "plantuml":
		// Most-common @startXXX directive determines type.
		if m := plantumlStartRe.FindStringSubmatch(source); m != nil {
			t := strings.ToLower(m[1])
			// "uml" is the generic Sequence/Class container — try one more pass
			// to find a more specific keyword.
			if t == "uml" {
				if specific := plantumlSecondaryType(source); specific != "" {
					return specific
				}
				return "uml"
			}
			return t
		}
	case "graphviz":
		if strings.Contains(source, "digraph") {
			return "directed"
		}
		if strings.Contains(source, "graph") {
			return "undirected"
		}
	case "d2":
		return "flow"
	case "markmap":
		// markmap always renders a mind map from Markdown.
		return "mindmap"
	case "excalidraw":
		return "freehand"
	case "drawio":
		return "structured"
	}
	return ""
}

var plantumlBlockHints = map[string]string{
	"@startsequence":  "sequence",
	"@startuml":       "",
	"@startactivity":  "activity",
	"@startclass":     "class",
	"@startobject":    "object",
	"@startcomponent": "component",
	"@startusecase":   "usecase",
	"@startstate":     "state",
	"@startmindmap":   "mindmap",
	"@startwbs":       "wbs",
	"@startgantt":     "gantt",
}

var plantumlKeywordHints = []struct {
	keyword string
	tag     string
}{
	{"participant", "sequence"},
	{"actor", "sequence"},
	{"->>", "sequence"},
	{"-->", "sequence"},
	{"class ", "class"},
	{"interface ", "class"},
	{"abstract ", "class"},
	{"package ", "package"},
	{"component ", "component"},
	{"node ", "deployment"},
	{"usecase ", "usecase"},
	{"state ", "state"},
	{":Step;", "activity"},
}

// plantumlSecondaryType scans the body for distinctive keywords when the start
// directive is the generic @startuml.
func plantumlSecondaryType(source string) string {
	for _, h := range plantumlKeywordHints {
		if strings.Contains(source, h.keyword) {
			return h.tag
		}
	}
	return ""
}

func dedupTags(tags []string) []string {
	seen := map[string]struct{}{}
	out := make([]string, 0, len(tags))
	for _, t := range tags {
		t = strings.ToLower(strings.TrimSpace(t))
		if t == "" {
			continue
		}
		if _, ok := seen[t]; ok {
			continue
		}
		seen[t] = struct{}{}
		out = append(out, t)
	}
	return out
}
