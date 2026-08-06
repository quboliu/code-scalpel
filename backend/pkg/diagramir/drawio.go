package diagramir

import (
	"fmt"
	"math"
	"strconv"
	"strings"
)

// RenderDrawio emits complete, well-formed mxXML. XML escaping is centralized
// in xmlEscapeAttr, and geometry is only emitted as mxGeometry child elements.
func RenderDrawio(ir *IR, lay LayoutResult) (string, error) {
	if ir == nil {
		return "", fmt.Errorf("IR is nil")
	}
	if len(lay.Nodes) == 0 {
		return "", fmt.Errorf("layout has no nodes")
	}

	var b strings.Builder
	b.WriteString(`<mxfile host="app.diagrams.net">`)
	b.WriteString(`<diagram id="diagram-ir" name="Page-1">`)
	b.WriteString(`<mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1200" pageHeight="800" math="0" shadow="0">`)
	b.WriteString(`<root>`)
	b.WriteString(`<mxCell id="0"/>`)
	b.WriteString(`<mxCell id="1" parent="0"/>`)

	for _, n := range ir.Nodes {
		r, ok := lay.Nodes[n.ID]
		if !ok {
			return "", fmt.Errorf("layout missing node %q", n.ID)
		}
		if err := validateRect(n.ID, r); err != nil {
			return "", err
		}
		fmt.Fprintf(&b,
			`<mxCell id="%s" value="%s" style="%s" vertex="1" parent="1">`,
			xmlEscapeAttr(n.ID),
			xmlEscapeAttr(n.Label),
			xmlEscapeAttr(drawioNodeStyle(n)),
		)
		fmt.Fprintf(&b,
			`<mxGeometry x="%s" y="%s" width="%s" height="%s" as="geometry"/>`,
			formatNumber(r.X),
			formatNumber(r.Y),
			formatNumber(r.W),
			formatNumber(r.H),
		)
		b.WriteString(`</mxCell>`)
	}

	for i, e := range ir.Edges {
		if _, ok := lay.Nodes[e.From]; !ok {
			return "", fmt.Errorf("edge %d source node %q has no layout", i, e.From)
		}
		if _, ok := lay.Nodes[e.To]; !ok {
			return "", fmt.Errorf("edge %d target node %q has no layout", i, e.To)
		}
		id := fmt.Sprintf("e%d", i+1)
		fmt.Fprintf(&b,
			`<mxCell id="%s" value="%s" style="%s" edge="1" parent="1" source="%s" target="%s">`,
			xmlEscapeAttr(id),
			xmlEscapeAttr(e.Label),
			xmlEscapeAttr(drawioEdgeStyle(e)),
			xmlEscapeAttr(e.From),
			xmlEscapeAttr(e.To),
		)
		points := lay.Edges[edgeKey(i, e)]
		if len(points) > 0 {
			b.WriteString(`<mxGeometry relative="1" as="geometry"><Array as="points">`)
			for _, p := range points {
				if err := validatePoint(id, p); err != nil {
					return "", err
				}
				fmt.Fprintf(&b, `<mxPoint x="%s" y="%s"/>`, formatNumber(p.X), formatNumber(p.Y))
			}
			b.WriteString(`</Array></mxGeometry>`)
		} else {
			b.WriteString(`<mxGeometry relative="1" as="geometry"/>`)
		}
		b.WriteString(`</mxCell>`)
	}

	b.WriteString(`</root></mxGraphModel></diagram></mxfile>`)
	return b.String(), nil
}

func drawioNodeStyle(n Node) string {
	style := "rounded=1;whiteSpace=wrap;html=1;"
	switch n.Shape {
	case ShapeStart, ShapeEnd:
		style = "ellipse;whiteSpace=wrap;html=1;"
	case ShapeDecision:
		style = "rhombus;whiteSpace=wrap;html=1;"
	case ShapeData:
		style = "shape=parallelogram;perimeter=parallelogramPerimeter;whiteSpace=wrap;html=1;"
	case ShapeDB:
		style = "shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=15;"
	case ShapeActor:
		style = "shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;"
	case ShapeComponent:
		style = "shape=component;whiteSpace=wrap;html=1;"
	case ShapeClass:
		style = "swimlane;whiteSpace=wrap;html=1;"
	case ShapeState:
		style = "rounded=1;whiteSpace=wrap;html=1;"
	case ShapeNote:
		style = "shape=note;whiteSpace=wrap;html=1;backgroundOutline=1;darkOpacity=0.05;"
	}
	if n.Style.Fill != "" {
		style += "fillColor=" + n.Style.Fill + ";"
	}
	if n.Style.Stroke != "" {
		style += "strokeColor=" + n.Style.Stroke + ";"
	}
	return style
}

func drawioEdgeStyle(e Edge) string {
	style := "edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;"
	switch e.Kind {
	case EdgeKindDashed:
		style += "dashed=1;"
	case EdgeKindDependency:
		style += "dashed=1;endArrow=open;"
	case EdgeKindInherit:
		style += "endArrow=block;endFill=0;"
	case EdgeKindCompose:
		style += "endArrow=diamond;endFill=1;"
	case EdgeKindAssoc:
		style += "endArrow=none;"
	default:
		style += "endArrow=block;endFill=1;"
	}
	switch e.Dir {
	case EdgeDirNone:
		style += "startArrow=none;endArrow=none;"
	case EdgeDirBoth:
		style += "startArrow=block;endArrow=block;"
	case EdgeDirForward:
	}
	return style
}

func validateRect(id string, r Rect) error {
	if invalidNumber(r.X) || invalidNumber(r.Y) || invalidNumber(r.W) || invalidNumber(r.H) {
		return fmt.Errorf("layout rect for node %q contains invalid number", id)
	}
	if r.W <= 0 || r.H <= 0 {
		return fmt.Errorf("layout rect for node %q has non-positive size %.2fx%.2f", id, r.W, r.H)
	}
	return nil
}

func validatePoint(id string, p Point) error {
	if invalidNumber(p.X) || invalidNumber(p.Y) {
		return fmt.Errorf("layout point for edge %q contains invalid number", id)
	}
	return nil
}

func invalidNumber(v float64) bool {
	return math.IsNaN(v) || math.IsInf(v, 0)
}

func formatNumber(v float64) string {
	v = math.Round(v*100) / 100
	return strconv.FormatFloat(v, 'f', -1, 64)
}

func xmlEscapeAttr(s string) string {
	repl := strings.NewReplacer(
		"&", "&amp;",
		"<", "&lt;",
		">", "&gt;",
		`"`, "&quot;",
	)
	return repl.Replace(s)
}
