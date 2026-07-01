package drawchat

import (
	"encoding/xml"
	"fmt"
	"html"
	"io"
	"math"
	"strings"
	"unicode/utf8"
)

const annotationGroundingPrefix = "【画布批注理解】"

type drawioNode struct {
	ID    string
	Label string
}

type drawioCell struct {
	ID    string
	Label string
	Kind  string
}

type rawDrawioCell struct {
	ID     string
	Value  string
	Style  string
	Vertex string
	Edge   string
	Parent string
}

func parseDrawioCells(source string) map[string]drawioCell {
	cells := map[string]drawioCell{}
	if strings.TrimSpace(source) == "" {
		return cells
	}

	decoder := xml.NewDecoder(strings.NewReader(source))
	decoder.Strict = false

	var rawCells []rawDrawioCell
	childCounts := map[string]int{}
	for {
		tok, err := decoder.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			return map[string]drawioCell{}
		}

		start, ok := tok.(xml.StartElement)
		if !ok || start.Name.Local != "mxCell" {
			continue
		}

		var cell rawDrawioCell
		for _, attr := range start.Attr {
			switch attr.Name.Local {
			case "id":
				cell.ID = strings.TrimSpace(attr.Value)
			case "value":
				cell.Value = attr.Value
			case "style":
				cell.Style = attr.Value
			case "vertex":
				cell.Vertex = strings.TrimSpace(attr.Value)
			case "edge":
				cell.Edge = strings.TrimSpace(attr.Value)
			case "parent":
				cell.Parent = strings.TrimSpace(attr.Value)
			}
		}
		if cell.Parent != "" {
			childCounts[cell.Parent]++
		}
		rawCells = append(rawCells, cell)
	}

	for _, cell := range rawCells {
		if cell.ID == "" || cell.ID == "0" || cell.ID == "1" {
			continue
		}
		cells[cell.ID] = drawioCell{
			ID:    cell.ID,
			Label: cleanDrawioLabel(cell.Value),
			Kind:  classifyDrawioCell(cell, childCounts[cell.ID]),
		}
	}
	return cells
}

func parseDrawioNodes(source string) []drawioNode {
	cellMap := parseDrawioCells(source)
	nodes := make([]drawioNode, 0, len(cellMap))
	for _, cell := range cellMap {
		if cell.Kind == "vertex" && strings.TrimSpace(cell.Label) != "" {
			nodes = append(nodes, drawioNode{ID: cell.ID, Label: cell.Label})
		}
	}
	return nodes
}

func classifyDrawioCell(cell rawDrawioCell, childCount int) string {
	style := strings.ToLower(cell.Style)
	switch {
	case cell.Edge == "1":
		return "edge"
	case cell.Vertex == "1" && (strings.Contains(style, "group") || strings.Contains(style, "swimlane") || childCount > 0):
		return "group"
	case cell.Vertex == "1":
		return "vertex"
	default:
		return "other"
	}
}

type resolvedDrawioTarget struct {
	CellID     string
	Label      string
	CellKind   string
	Confidence float64
}

func resolveDrawioAnnotationTargets(annotations []AnnotationInput, cellMap map[string]drawioCell) (map[int][]resolvedDrawioTarget, []resolvedDrawioTarget) {
	byAnnotation := map[int][]resolvedDrawioTarget{}
	var all []resolvedDrawioTarget

	for i, ann := range annotations {
		for _, target := range ann.Targets {
			cellID := strings.TrimSpace(target.CellID)
			if cellID == "" || cellID == "0" || cellID == "1" {
				continue
			}

			cellKind := strings.TrimSpace(target.CellKind)
			label := ""
			if sourceCell, ok := cellMap[cellID]; ok {
				label = sourceCell.Label
				if sourceCell.Kind != "" {
					cellKind = sourceCell.Kind
				}
			}
			if cellKind == "" {
				cellKind = "other"
			}

			resolved := resolvedDrawioTarget{
				CellID:     cellID,
				Label:      label,
				CellKind:   cellKind,
				Confidence: target.Confidence,
			}
			byAnnotation[i] = append(byAnnotation[i], resolved)
			all = append(all, resolved)
		}
	}
	return byAnnotation, all
}

func buildAnnotationGrounding(req Request) string {
	if len(req.Annotations) == 0 {
		return ""
	}

	var b strings.Builder
	b.WriteString(annotationGroundingPrefix)
	b.WriteString("\n<hard-scope 指令：只修改下面批注明确指向的元素/区域；不要改其它节点、布局、样式，除非用户要求。位置/大小/相对距离/对齐属于结构化编辑，直接改 mxGeometry 的 x/y/width/height；颜色/线型/字体改 style；整图重排走 IR 重新布局。>\n")

	if strings.EqualFold(strings.TrimSpace(req.Engine), "drawio") {
		cellMap := parseDrawioCells(req.Source)
		targetsByAnnotation, allTargets := resolveDrawioAnnotationTargets(req.Annotations, cellMap)
		if len(allTargets) == 0 {
			b.WriteString("\n未能精确解析框选命中的元素，请让用户重选/点选具体节点；不要根据源码坐标、mxGeometry 或区域位置猜测目标。\n")
			return strings.TrimRight(b.String(), "\n")
		}

		b.WriteString("\n**命中节点（权威）**：\n")
		for _, target := range allTargets {
			fmt.Fprintf(
				&b,
				"- cell_id=`%s` label=`%s` [%s] confidence=%.2f\n",
				oneLine(target.CellID, 160),
				oneLine(target.Label, 240),
				oneLine(target.CellKind, 40),
				target.Confidence,
			)
		}
		b.WriteString("这是用户精确框选命中的元素，请按 cell id 定位修改；不得用 mxGeometry 坐标反推其它候选目标。\n")

		b.WriteString("\n用户批注：\n")
		for i, ann := range req.Annotations {
			fmt.Fprintf(&b, "- #%d [%s]", i+1, annotationKindLabel(ann.Kind))
			if targets := targetsByAnnotation[i]; len(targets) > 0 {
				ids := make([]string, 0, len(targets))
				for _, target := range targets {
					ids = append(ids, fmt.Sprintf("cell_id=`%s`", oneLine(target.CellID, 120)))
				}
				fmt.Fprintf(&b, " 命中 %s", strings.Join(ids, " / "))
			} else {
				b.WriteString(" 未命中权威 cell（不要据此猜测）")
			}
			if comment := oneLine(ann.Comment, 500); comment != "" {
				fmt.Fprintf(&b, " 批注：%s", comment)
			}
			b.WriteByte('\n')
		}
		return strings.TrimRight(b.String(), "\n")
	}

	b.WriteString("\n用户批注：\n")
	for i, ann := range req.Annotations {
		fmt.Fprintf(&b, "- #%d [%s]", i+1, annotationKindLabel(ann.Kind))
		if ann.Region != nil {
			fmt.Fprintf(&b, " 位于画布 %s 区域(%s)", regionDirection(*ann.Region), formatRegion(*ann.Region))
		} else {
			b.WriteString(" 位于画布 未知区域")
		}
		if selected := oneLine(ann.SelectedText, 240); selected != "" {
			fmt.Fprintf(&b, "：「%s」", selected)
		}
		if comment := oneLine(ann.Comment, 500); comment != "" {
			fmt.Fprintf(&b, " 批注：%s", comment)
		}
		b.WriteByte('\n')
	}
	return strings.TrimRight(b.String(), "\n")
}

func drawioHasAnnotations(req Request) bool {
	return strings.EqualFold(strings.TrimSpace(req.Engine), "drawio") && len(req.Annotations) > 0
}

func drawioHasAnnotationTargets(req Request) bool {
	if !drawioHasAnnotations(req) {
		return false
	}
	for _, ann := range req.Annotations {
		for _, target := range ann.Targets {
			cellID := strings.TrimSpace(target.CellID)
			if cellID != "" && cellID != "0" && cellID != "1" {
				return true
			}
		}
	}
	return false
}

func composeGroundedQuery(annotationGrounding, visionObservation, query string) string {
	annotationGrounding = strings.TrimSpace(annotationGrounding)
	visionObservation = strings.TrimSpace(visionObservation)
	queryEmpty := strings.TrimSpace(query) == ""

	if annotationGrounding != "" {
		if visionObservation != "" {
			annotationGrounding += "\n\n图像观察：\n" + visionObservation
		}
		if queryEmpty {
			return annotationGrounding
		}
		return annotationGrounding + "\n\n" + query
	}

	if visionObservation != "" {
		if queryEmpty {
			return annotationGroundingPrefix + "\n图像观察：\n" + visionObservation
		}
		return annotationGroundingPrefix + "\n图像观察：\n" + visionObservation + "\n\n" + query
	}

	return query
}

func cleanDrawioLabel(value string) string {
	text := stripHTMLTags(value)
	text = html.UnescapeString(text)
	return compactWhitespace(text)
}

func stripHTMLTags(value string) string {
	var b strings.Builder
	for i := 0; i < len(value); {
		if value[i] != '<' || !looksLikeHTMLTag(value[i:]) {
			r, size := utf8.DecodeRuneInString(value[i:])
			if r == utf8.RuneError && size == 1 {
				i++
				continue
			}
			b.WriteRune(r)
			i += size
			continue
		}

		end := strings.IndexByte(value[i:], '>')
		if end < 0 {
			break
		}
		tag := strings.ToLower(strings.TrimSpace(value[i+1 : i+end]))
		if strings.HasPrefix(tag, "br") || strings.HasPrefix(tag, "/p") || strings.HasPrefix(tag, "/div") {
			b.WriteByte(' ')
		}
		i += end + 1
	}
	return b.String()
}

func looksLikeHTMLTag(value string) bool {
	if len(value) < 3 || value[0] != '<' {
		return false
	}
	i := 1
	if value[i] == '/' {
		i++
	}
	if i >= len(value) {
		return false
	}
	return (value[i] >= 'a' && value[i] <= 'z') || (value[i] >= 'A' && value[i] <= 'Z') || value[i] == '!'
}

func compactWhitespace(value string) string {
	return strings.Join(strings.Fields(value), " ")
}

func oneLine(value string, limit int) string {
	value = compactWhitespace(strings.TrimSpace(value))
	if limit <= 0 || len([]rune(value)) <= limit {
		return value
	}
	runes := []rune(value)
	return string(runes[:limit]) + "..."
}

func annotationKindLabel(kind string) string {
	switch strings.TrimSpace(kind) {
	case "marquee":
		return "框选区域"
	case "pen":
		return "手绘圈选"
	case "point":
		return "批注点"
	default:
		return "批注"
	}
}

func regionDirection(r AnnotationRect) string {
	cx := clamp01(r.X + r.W/2)
	cy := clamp01(r.Y + r.H/2)
	col := thirdIndex(cx)
	row := thirdIndex(cy)
	directions := [3][3]string{
		{"左上", "上中", "右上"},
		{"左中", "居中", "右中"},
		{"左下", "下中", "右下"},
	}
	return directions[row][col]
}

func thirdIndex(v float64) int {
	v = clamp01(v)
	switch {
	case v < 1.0/3.0:
		return 0
	case v < 2.0/3.0:
		return 1
	default:
		return 2
	}
}

func formatRegion(r AnnotationRect) string {
	return fmt.Sprintf("x%s y%s %s×%s", percent(r.X), percent(r.Y), percent(r.W), percent(r.H))
}

func percent(v float64) string {
	if math.IsNaN(v) || math.IsInf(v, 0) {
		v = 0
	}
	return fmt.Sprintf("%.0f%%", math.Round(clamp01(v)*100))
}

func clamp01(v float64) float64 {
	if math.IsNaN(v) || math.IsInf(v, 0) {
		return 0
	}
	if v < 0 {
		return 0
	}
	if v > 1 {
		return 1
	}
	return v
}
