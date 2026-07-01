package diagramir

import (
	"fmt"
	"strconv"
	"strings"
)

func irToDOT(ir *IR) string {
	return BuildDOT(ir)
}

// BuildDOT converts IR into a deterministic DOT graph for Graphviz layout.
func BuildDOT(ir *IR) string {
	var b strings.Builder
	b.WriteString("digraph G {\n")
	fmt.Fprintf(&b, "  graph [rankdir=%s, nodesep=0.7, ranksep=0.9, margin=0.1, pad=0.2, splines=true, overlap=false];\n", ir.Direction)
	b.WriteString("  node [fontname=\"Arial\", fontsize=12, margin=\"0.12,0.08\", width=1.5, height=0.6, fixedsize=false, style=\"rounded,filled\", color=\"#6c8ebf\", fillcolor=\"#dae8fc\"];\n")
	b.WriteString("  edge [fontname=\"Arial\", fontsize=10, color=\"#444444\", arrowsize=0.8];\n")

	groupMembers := membersByGroup(ir)
	for _, g := range ir.Groups {
		members := groupMembers[g.ID]
		if len(members) == 0 {
			continue
		}
		fmt.Fprintf(&b, "  subgraph %s {\n", dotID("cluster_"+g.ID))
		fmt.Fprintf(&b, "    label=%s;\n", dotString(g.Label))
		b.WriteString("    color=\"#d0d7de\";\n")
		if g.Style.Fill != "" {
			fmt.Fprintf(&b, "    bgcolor=%s;\n", dotString(g.Style.Fill))
		}
		if g.Style.Stroke != "" {
			fmt.Fprintf(&b, "    color=%s;\n", dotString(g.Style.Stroke))
		}
		for _, id := range members {
			fmt.Fprintf(&b, "    %s;\n", dotID(id))
		}
		b.WriteString("  }\n")
	}

	for _, n := range ir.Nodes {
		attrs := []string{
			"label=" + dotString(n.Label),
			"shape=" + dotString(graphvizShape(n.Shape)),
			"width=" + dotString(nodeWidthHint(n)),
			"height=" + dotString(nodeHeightHint(n)),
		}
		if n.Style.Fill != "" {
			attrs = append(attrs, "fillcolor="+dotString(n.Style.Fill))
		}
		if n.Style.Stroke != "" {
			attrs = append(attrs, "color="+dotString(n.Style.Stroke))
		}
		if n.Shape == ShapeDecision || n.Shape == ShapeDB || n.Shape == ShapeData {
			attrs = append(attrs, "style="+dotString("filled"))
		}
		fmt.Fprintf(&b, "  %s [%s];\n", dotID(n.ID), strings.Join(attrs, ", "))
	}
	for _, e := range ir.Edges {
		attrs := []string{}
		if e.Label != "" {
			attrs = append(attrs, "label="+dotString(e.Label))
		}
		if e.Kind == EdgeKindDashed || e.Kind == EdgeKindDependency {
			attrs = append(attrs, "style="+dotString("dashed"))
		}
		if e.Dir == EdgeDirNone {
			attrs = append(attrs, "dir="+dotString("none"))
		} else if e.Dir == EdgeDirBoth {
			attrs = append(attrs, "dir="+dotString("both"))
		}
		if len(attrs) > 0 {
			fmt.Fprintf(&b, "  %s -> %s [%s];\n", dotID(e.From), dotID(e.To), strings.Join(attrs, ", "))
		} else {
			fmt.Fprintf(&b, "  %s -> %s;\n", dotID(e.From), dotID(e.To))
		}
	}
	b.WriteString("}\n")
	return b.String()
}

func membersByGroup(ir *IR) map[string][]string {
	out := make(map[string][]string, len(ir.Groups))
	for _, g := range ir.Groups {
		out[g.ID] = append(out[g.ID], g.Members...)
	}
	for _, n := range ir.Nodes {
		if n.Group != "" {
			out[n.Group] = append(out[n.Group], n.ID)
		}
	}
	for k := range out {
		out[k] = dedupeStrings(out[k])
	}
	return out
}

func graphvizShape(s Shape) string {
	switch s {
	case ShapeStart, ShapeEnd:
		return "ellipse"
	case ShapeDecision:
		return "diamond"
	case ShapeData:
		return "parallelogram"
	case ShapeDB:
		return "cylinder"
	case ShapeActor:
		return "ellipse"
	case ShapeComponent:
		return "component"
	case ShapeClass:
		return "record"
	case ShapeState:
		return "box"
	case ShapeNote:
		return "note"
	default:
		return "box"
	}
}

func nodeWidthHint(n Node) string {
	width := 1.35
	if l := len([]rune(n.Label)); l > 14 {
		width += float64(l-14) * 0.045
	}
	if n.Shape == ShapeDecision {
		width += 0.25
	}
	if width > 3.2 {
		width = 3.2
	}
	return strconv.FormatFloat(width, 'f', 2, 64)
}

func nodeHeightHint(n Node) string {
	switch n.Shape {
	case ShapeDecision:
		return "0.85"
	case ShapeActor:
		return "0.95"
	default:
		return "0.60"
	}
}

func dotID(id string) string {
	return dotString(id)
}

func dotString(s string) string {
	return strconv.Quote(s)
}
