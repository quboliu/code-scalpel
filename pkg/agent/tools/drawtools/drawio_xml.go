package drawtools

import (
	"bytes"
	"context"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"math"
	"sort"
	"strconv"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

type drawioXMLValidation struct {
	Warnings []string
}

type drawioXMLDoc struct {
	XMLName  xml.Name           `xml:"mxfile"`
	Diagrams []drawioXMLDiagram `xml:"diagram"`
}

type drawioXMLDiagram struct {
	Model drawioXMLModel `xml:"mxGraphModel"`
}

type drawioXMLModel struct {
	Root drawioXMLRoot `xml:"root"`
}

type drawioXMLRoot struct {
	Cells []drawioXMLCell `xml:"mxCell"`
}

type drawioXMLCell struct {
	ID       string          `xml:"id,attr"`
	Parent   string          `xml:"parent,attr"`
	Vertex   string          `xml:"vertex,attr"`
	Edge     string          `xml:"edge,attr"`
	Source   string          `xml:"source,attr"`
	Target   string          `xml:"target,attr"`
	Geometry *drawioGeometry `xml:"mxGeometry"`
}

type drawioGeometry struct {
	X        string `xml:"x,attr"`
	Y        string `xml:"y,attr"`
	Width    string `xml:"width,attr"`
	Height   string `xml:"height,attr"`
	As       string `xml:"as,attr"`
	Relative string `xml:"relative,attr"`
}

type drawioBox struct {
	id     string
	x      float64
	y      float64
	width  float64
	height float64
}

func generateDrawioXMLDirect(ctx context.Context, llm agent.CompletionProvider, model, userPrompt string) (string, error) {
	return completeDrawioXMLWithRepair(ctx, llm, model, PromptCommon+EngineCheatsheet("drawio"), userPrompt)
}

func editDrawioXMLDirect(ctx context.Context, llm agent.CompletionProvider, model, currentSource, instruction string) (string, error) {
	user := fmt.Sprintf(
		"当前 drawio mxXML：\n%s\n\n修改指令：\n%s\n\n只做指令要求的最小改动，保持现有 id、坐标、分组和样式结构稳定。请输出修改后的完整 drawio mxXML，不要 markdown 围栏。",
		currentSource, instruction,
	)
	system := PromptCommon +
		"\n本次任务是「drawio mxXML 增量修改」：保持原 XML 的 id / 坐标 / 分组 / 样式结构，只做指令要求的最小改动。" +
		"\n返回完整的新 mxXML，不要 diff 格式。" +
		EngineCheatsheet("drawio")
	return completeDrawioXMLWithRepair(ctx, llm, model, system, user)
}

func completeDrawioXMLWithRepair(ctx context.Context, llm agent.CompletionProvider, model, systemPrompt, userPrompt string) (string, error) {
	content, err := completeDrawioXMLOnce(ctx, llm, model, systemPrompt, userPrompt)
	if err != nil {
		return "", err
	}
	validation, parseErr := ValidateDrawioXML(content)
	if parseErr == nil && len(validation.Warnings) == 0 {
		return strings.TrimSpace(content), nil
	}

	feedback := drawioXMLValidationFeedback(parseErr, validation.Warnings)
	repairPrompt := fmt.Sprintf(`上一版 drawio mxXML 校验需要修复。

校验反馈：
%s

上一版内容：
%s

请只输出修复后的完整 drawio mxXML，不要解释，不要代码围栏。`, feedback, content)

	content, err = completeDrawioXMLOnce(ctx, llm, model, systemPrompt, repairPrompt)
	if err != nil {
		return "", err
	}
	_, parseErr = ValidateDrawioXML(content)
	if parseErr != nil {
		return "", fmt.Errorf("drawio XML validation failed after repair retry: %w", parseErr)
	}
	return strings.TrimSpace(content), nil
}

func completeDrawioXMLOnce(ctx context.Context, llm agent.CompletionProvider, model, systemPrompt, userPrompt string) (string, error) {
	res, err := llm.Complete(ctx, agent.CompletionRequest{
		Model:        model,
		SystemPrompt: systemPrompt,
		UserPrompt:   userPrompt,
		MaxTokens:    generationMaxOutputTokens,
		Temperature:  generationTemperature,
	})
	if err != nil {
		return "", err
	}
	return stripCodeFence(res.Content), nil
}

func drawioXMLValidationFeedback(err error, warnings []string) string {
	var parts []string
	if err != nil {
		parts = append(parts, err.Error())
	}
	for _, warning := range warnings {
		parts = append(parts, "warning: "+warning)
	}
	if len(parts) == 0 {
		return "无"
	}
	return strings.Join(parts, "\n")
}

func ValidateDrawioXML(source string) (drawioXMLValidation, error) {
	source = strings.TrimSpace(source)
	if source == "" {
		return drawioXMLValidation{}, fmt.Errorf("drawio XML is empty")
	}

	decoder := xml.NewDecoder(strings.NewReader(source))
	decoder.Strict = true
	root, err := decodeDrawioRoot(decoder)
	if err != nil {
		return drawioXMLValidation{}, err
	}
	if root == nil {
		return drawioXMLValidation{}, fmt.Errorf("drawio XML must contain <mxGraphModel><root>")
	}
	if len(root.Cells) == 0 {
		return drawioXMLValidation{}, fmt.Errorf("drawio XML root must contain mxCell entries")
	}

	ids := map[string]bool{}
	connectableIDs := map[string]bool{}
	boxes := make([]drawioBox, 0)
	hasZero := false
	hasOne := false
	for i, cell := range root.Cells {
		id := strings.TrimSpace(cell.ID)
		if id == "" {
			return drawioXMLValidation{}, fmt.Errorf("mxCell[%d] missing id", i)
		}
		if ids[id] {
			return drawioXMLValidation{}, fmt.Errorf("duplicate mxCell id %q", id)
		}
		ids[id] = true
		hasZero = hasZero || id == "0"
		hasOne = hasOne || id == "1"

		if cell.Vertex == "1" {
			connectableIDs[id] = true
			box, err := validateDrawioVertexGeometry(cell)
			if err != nil {
				return drawioXMLValidation{}, fmt.Errorf("mxCell %q: %w", id, err)
			}
			box.id = id
			boxes = append(boxes, box)
		}
		if cell.Edge == "1" {
			connectableIDs[id] = true
		}
	}
	if !hasZero || !hasOne {
		return drawioXMLValidation{}, fmt.Errorf(`drawio XML root must include base cells id="0" and id="1"`)
	}

	for _, cell := range root.Cells {
		if cell.Edge != "1" {
			continue
		}
		id := strings.TrimSpace(cell.ID)
		if sourceID := strings.TrimSpace(cell.Source); sourceID != "" && !connectableIDs[sourceID] {
			return drawioXMLValidation{}, fmt.Errorf("mxCell %q edge source %q does not reference an existing vertex/edge", id, sourceID)
		}
		if targetID := strings.TrimSpace(cell.Target); targetID != "" && !connectableIDs[targetID] {
			return drawioXMLValidation{}, fmt.Errorf("mxCell %q edge target %q does not reference an existing vertex/edge", id, targetID)
		}
	}

	return drawioXMLValidation{Warnings: drawioOverlapWarnings(boxes)}, nil
}

func decodeDrawioRoot(decoder *xml.Decoder) (*drawioXMLRoot, error) {
	for {
		token, err := decoder.Token()
		if err != nil {
			return nil, fmt.Errorf("drawio XML is not well-formed: %w", err)
		}
		start, ok := token.(xml.StartElement)
		if !ok {
			continue
		}
		switch start.Name.Local {
		case "mxfile":
			var doc drawioXMLDoc
			if err := decoder.DecodeElement(&doc, &start); err != nil {
				return nil, fmt.Errorf("drawio XML is not well-formed: %w", err)
			}
			for _, diagram := range doc.Diagrams {
				if len(diagram.Model.Root.Cells) > 0 {
					root := diagram.Model.Root
					return &root, nil
				}
			}
			return nil, nil
		case "mxGraphModel":
			var model drawioXMLModel
			if err := decoder.DecodeElement(&model, &start); err != nil {
				return nil, fmt.Errorf("drawio XML is not well-formed: %w", err)
			}
			return &model.Root, nil
		default:
			return nil, fmt.Errorf("drawio XML root element must be <mxfile> or <mxGraphModel>, got <%s>", start.Name.Local)
		}
	}
}

func validateDrawioVertexGeometry(cell drawioXMLCell) (drawioBox, error) {
	if cell.Geometry == nil {
		return drawioBox{}, fmt.Errorf("vertex must contain <mxGeometry ... as=\"geometry\"/> child")
	}
	if strings.TrimSpace(cell.Geometry.As) != "geometry" {
		return drawioBox{}, fmt.Errorf("mxGeometry must have as=\"geometry\"")
	}
	x, err := parseDrawioNumber(cell.Geometry.X, "x")
	if err != nil {
		return drawioBox{}, err
	}
	y, err := parseDrawioNumber(cell.Geometry.Y, "y")
	if err != nil {
		return drawioBox{}, err
	}
	width, err := parseDrawioNumber(cell.Geometry.Width, "width")
	if err != nil {
		return drawioBox{}, err
	}
	height, err := parseDrawioNumber(cell.Geometry.Height, "height")
	if err != nil {
		return drawioBox{}, err
	}
	if width <= 0 || height <= 0 {
		return drawioBox{}, fmt.Errorf("mxGeometry width/height must be > 0")
	}
	return drawioBox{x: x, y: y, width: width, height: height}, nil
}

func parseDrawioNumber(raw, field string) (float64, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return 0, fmt.Errorf("mxGeometry %s is required", field)
	}
	n, err := strconv.ParseFloat(raw, 64)
	if err != nil || math.IsNaN(n) || math.IsInf(n, 0) {
		return 0, fmt.Errorf("mxGeometry %s must be a valid number", field)
	}
	return n, nil
}

func drawioOverlapWarnings(boxes []drawioBox) []string {
	var warnings []string
	for i := 0; i < len(boxes); i++ {
		for j := i + 1; j < len(boxes); j++ {
			a := boxes[i]
			b := boxes[j]
			intersection := drawioIntersectionArea(a, b)
			if intersection <= 0 {
				continue
			}
			minArea := math.Min(a.width*a.height, b.width*b.height)
			if minArea <= 0 {
				continue
			}
			ratio := intersection / minArea
			if ratio >= 0.50 {
				warnings = append(warnings, fmt.Sprintf("vertices %q and %q overlap %.0f%% of the smaller area", a.id, b.id, ratio*100))
			}
		}
	}
	return warnings
}

func drawioIntersectionArea(a, b drawioBox) float64 {
	x1 := math.Max(a.x, b.x)
	y1 := math.Max(a.y, b.y)
	x2 := math.Min(a.x+a.width, b.x+b.width)
	y2 := math.Min(a.y+a.height, b.y+b.height)
	if x2 <= x1 || y2 <= y1 {
		return 0
	}
	return (x2 - x1) * (y2 - y1)
}

type drawioCellPatch struct {
	CellID string            `json:"cell_id"`
	Style  map[string]string `json:"style,omitempty"`
	Value  *string           `json:"value,omitempty"`
}

func applyDrawioCellPatches(source, rawPatches string) (string, error) {
	rawPatches = strings.TrimSpace(rawPatches)
	if rawPatches == "" {
		return source, nil
	}
	var patches []drawioCellPatch
	if err := json.Unmarshal([]byte(rawPatches), &patches); err != nil {
		return "", fmt.Errorf("parse cell_patches: %w", err)
	}
	if len(patches) == 0 {
		return source, nil
	}

	out := source
	for i, patch := range patches {
		cellID := strings.TrimSpace(patch.CellID)
		if cellID == "" {
			return "", fmt.Errorf("cell_patches[%d].cell_id is required", i)
		}
		next, err := applyDrawioCellPatch(out, drawioCellPatch{
			CellID: cellID,
			Style:  patch.Style,
			Value:  patch.Value,
		})
		if err != nil {
			return "", err
		}
		out = next
	}
	if _, err := ValidateDrawioXML(out); err != nil {
		return "", fmt.Errorf("patched drawio XML is invalid: %w", err)
	}
	return out, nil
}

func applyDrawioCellPatch(source string, patch drawioCellPatch) (string, error) {
	start, end, tag, err := findDrawioCellStartTag(source, patch.CellID)
	if err != nil {
		return "", err
	}
	attrs, err := parseXMLStartTagAttrs(tag)
	if err != nil {
		return "", fmt.Errorf("parse mxCell %q attributes: %w", patch.CellID, err)
	}

	if len(patch.Style) > 0 {
		currentStyle := attrValue(attrs, "style")
		style := mergeDrawioStyle(currentStyle, patch.Style)
		tag, err = upsertXMLAttr(tag, "style", style)
		if err != nil {
			return "", err
		}
	}
	if patch.Value != nil {
		tag, err = upsertXMLAttr(tag, "value", *patch.Value)
		if err != nil {
			return "", err
		}
	}
	return source[:start] + tag + source[end:], nil
}

func findDrawioCellStartTag(source, cellID string) (int, int, string, error) {
	offset := 0
	for {
		idx := strings.Index(source[offset:], "<mxCell")
		if idx < 0 {
			break
		}
		start := offset + idx
		end := findXMLTagEnd(source, start)
		if end < 0 {
			return 0, 0, "", fmt.Errorf("unterminated mxCell start tag while looking for %q", cellID)
		}
		tag := source[start : end+1]
		attrs, err := parseXMLStartTagAttrs(tag)
		if err == nil && attrValue(attrs, "id") == cellID {
			return start, end + 1, tag, nil
		}
		offset = end + 1
	}
	return 0, 0, "", fmt.Errorf("cell_patches references unknown cell_id %q", cellID)
}

func findXMLTagEnd(source string, start int) int {
	quote := byte(0)
	for i := start; i < len(source); i++ {
		ch := source[i]
		if quote != 0 {
			if ch == quote {
				quote = 0
			}
			continue
		}
		if ch == '"' || ch == '\'' {
			quote = ch
			continue
		}
		if ch == '>' {
			return i
		}
	}
	return -1
}

type xmlAttr struct {
	Name  string
	Value string
}

func parseXMLStartTagAttrs(tag string) ([]xmlAttr, error) {
	decoder := xml.NewDecoder(strings.NewReader(tag))
	for {
		token, err := decoder.Token()
		if err != nil {
			return nil, err
		}
		if start, ok := token.(xml.StartElement); ok {
			attrs := make([]xmlAttr, 0, len(start.Attr))
			for _, attr := range start.Attr {
				attrs = append(attrs, xmlAttr{Name: attr.Name.Local, Value: attr.Value})
			}
			return attrs, nil
		}
	}
}

func attrValue(attrs []xmlAttr, name string) string {
	for _, attr := range attrs {
		if attr.Name == name {
			return attr.Value
		}
	}
	return ""
}

func upsertXMLAttr(tag, name, value string) (string, error) {
	attrs, err := parseXMLStartTagAttrs(tag)
	if err != nil {
		return "", err
	}
	escaped := xmlEscapeAttr(value)
	for _, attr := range attrs {
		if attr.Name != name {
			continue
		}
		return replaceXMLAttrValue(tag, name, escaped)
	}

	insertAt := len(tag) - 1
	if strings.HasSuffix(tag, "/>") {
		insertAt = len(tag) - 2
	}
	return tag[:insertAt] + fmt.Sprintf(` %s=%q`, name, escaped) + tag[insertAt:], nil
}

func replaceXMLAttrValue(tag, name, escapedValue string) (string, error) {
	searchFrom := 0
	for {
		idx := strings.Index(tag[searchFrom:], name)
		if idx < 0 {
			return "", fmt.Errorf("attribute %q not found", name)
		}
		idx += searchFrom
		beforeOK := idx == 0 || isXMLAttrBoundary(tag[idx-1])
		after := idx + len(name)
		if beforeOK && after < len(tag) && tag[after] == '=' {
			quotePos := after + 1
			if quotePos >= len(tag) || (tag[quotePos] != '"' && tag[quotePos] != '\'') {
				return "", fmt.Errorf("attribute %q has invalid quote", name)
			}
			quote := tag[quotePos]
			valueStart := quotePos + 1
			valueEnd := valueStart
			for valueEnd < len(tag) && tag[valueEnd] != quote {
				valueEnd++
			}
			if valueEnd >= len(tag) {
				return "", fmt.Errorf("attribute %q is unterminated", name)
			}
			return tag[:valueStart] + escapedValue + tag[valueEnd:], nil
		}
		searchFrom = after
	}
}

func isXMLAttrBoundary(ch byte) bool {
	return ch == ' ' || ch == '\n' || ch == '\r' || ch == '\t'
}

func xmlEscapeAttr(value string) string {
	var buf bytes.Buffer
	if err := xml.EscapeText(&buf, []byte(value)); err != nil {
		return value
	}
	return strings.ReplaceAll(buf.String(), `"`, "&quot;")
}

func mergeDrawioStyle(current string, patch map[string]string) string {
	type entry struct {
		key   string
		value string
		raw   string
	}
	var entries []entry
	index := map[string]int{}
	for _, part := range strings.Split(current, ";") {
		if part == "" {
			continue
		}
		key, value, ok := strings.Cut(part, "=")
		key = strings.TrimSpace(key)
		if key == "" {
			continue
		}
		if ok {
			index[key] = len(entries)
			entries = append(entries, entry{key: key, value: strings.TrimSpace(value)})
		} else {
			index[key] = len(entries)
			entries = append(entries, entry{key: key, raw: key})
		}
	}

	keys := make([]string, 0, len(patch))
	for key := range patch {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	for _, key := range keys {
		cleanKey := strings.TrimSpace(key)
		if cleanKey == "" {
			continue
		}
		value := strings.TrimSpace(patch[key])
		if pos, ok := index[cleanKey]; ok {
			entries[pos].value = value
			entries[pos].raw = ""
			continue
		}
		index[cleanKey] = len(entries)
		entries = append(entries, entry{key: cleanKey, value: value})
	}

	parts := make([]string, 0, len(entries))
	for _, entry := range entries {
		if entry.raw != "" {
			parts = append(parts, entry.raw)
			continue
		}
		parts = append(parts, entry.key+"="+entry.value)
	}
	if len(parts) == 0 {
		return ""
	}
	return strings.Join(parts, ";") + ";"
}
