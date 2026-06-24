package doccreation

import (
	"encoding/json"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const markdownPatchFormatV1 = "markdown_ast_v1"

type markdownPatchDocument struct {
	Format     string                   `json:"format"`
	Operations []markdownPatchOperation `json:"operations"`
}

type markdownPatchOperation struct {
	Op       string       `json:"op"`
	Heading  string       `json:"heading,omitempty"`
	Markdown string       `json:"markdown"`
	Anchor   *rangeAnchor `json:"anchor,omitempty"`
}

// rangeAnchor 用 text-context 锚定选区（不存前端 offset，避开 UTF-16/byte 坑）。
type rangeAnchor struct {
	SelectedText string `json:"selected_text"`
	Prefix       string `json:"prefix,omitempty"`
	Suffix       string `json:"suffix,omitempty"`
}

// planSelectionAnchor 从 plan_json.selection_anchor 解析。
type planSelectionAnchor struct {
	SelectionAnchor *struct {
		SelectedText string `json:"selected_text"`
		Prefix       string `json:"prefix"`
		Suffix       string `json:"suffix"`
	} `json:"selection_anchor"`
}

// resolveTextAnchor 在 markdown 上用 selected_text + prefix/suffix 唯一定位选区 byte range。
// 返回 [start,end)；0 个或多个匹配均报冲突（不猜）。
func resolveTextAnchor(markdown string, a rangeAnchor) (int, int, error) {
	sel := a.SelectedText
	if sel == "" {
		return 0, 0, ErrProposalConflict
	}
	var matches [][2]int
	from := 0
	for {
		i := strings.Index(markdown[from:], sel)
		if i < 0 {
			break
		}
		start := from + i
		end := start + len(sel)
		prefixOK := a.Prefix == "" || strings.HasSuffix(markdown[:start], a.Prefix)
		suffixOK := a.Suffix == "" || strings.HasPrefix(markdown[end:], a.Suffix)
		if prefixOK && suffixOK {
			matches = append(matches, [2]int{start, end})
		}
		from = start + 1
	}
	if len(matches) != 1 {
		return 0, 0, ErrProposalConflict // 0=unresolved / >1=ambiguous，均交用户重选
	}
	return matches[0][0], matches[0][1], nil
}

func spliceText(markdown string, start, end int, replacement string) string {
	if start < 0 || end > len(markdown) || start > end {
		return markdown
	}
	return markdown[:start] + replacement + markdown[end:]
}

// rangeReplacementOverreach 兜底：agent 输出疑似整篇/把上下文带了出来 → 视为越界。
// 注意：prefix/suffix 可能是 "\n" 之类短/空白串，多行替换必然包含它们；只有当
// 上下文是"足够长的非空白片段"且被整段包含时才判越界，否则会误杀正常多行替换。
func rangeReplacementOverreach(replacement string, a rangeAnchor) bool {
	if isSubstantialContext(a.Prefix) && strings.Contains(replacement, a.Prefix) {
		return true
	}
	if isSubstantialContext(a.Suffix) && strings.Contains(replacement, a.Suffix) {
		return true
	}
	return len(replacement) > len(a.SelectedText)*30+512
}

// isSubstantialContext：非空白内容 ≥ 12 字符才算"实质上下文"，避免 "\n"/短前缀误判。
func isSubstantialContext(s string) bool {
	return len([]rune(strings.TrimSpace(s))) >= 12
}

func parsePlanSelectionAnchor(planJSON string) *rangeAnchor {
	raw := strings.TrimSpace(planJSON)
	if raw == "" {
		return nil
	}
	var p planSelectionAnchor
	if err := json.Unmarshal([]byte(raw), &p); err != nil || p.SelectionAnchor == nil {
		return nil
	}
	if strings.TrimSpace(p.SelectionAnchor.SelectedText) == "" {
		return nil
	}
	return &rangeAnchor{
		SelectedText: p.SelectionAnchor.SelectedText,
		Prefix:       p.SelectionAnchor.Prefix,
		Suffix:       p.SelectionAnchor.Suffix,
	}
}

func buildMarkdownPatchForProposal(
	plan *models.DocCreationPlan,
	doc *models.Document,
	operation string,
	preview string,
	template *templateVersionRecord,
	diagramRefs []diagramReference,
) (markdownPatchDocument, string, error) {
	baseMarkdown := ""
	if doc != nil {
		baseMarkdown = doc.Markdown
	}
	goal := strings.TrimSpace(plan.Goal)
	if goal == "" {
		goal = "修改建议"
	}

	var op markdownPatchOperation
	switch operation {
	case models.DocumentProposalOpAppendSection:
		sectionMarkdown := appendSectionMarkdownFromPreview(baseMarkdown, preview)
		if sectionMarkdown == "" {
			sectionMarkdown = ensureSectionMarkdown(goal, preview)
		}
		op = markdownPatchOperation{
			Op:       models.DocumentProposalOpAppendSection,
			Heading:  goal,
			Markdown: sectionMarkdown,
		}
	case models.DocumentProposalOpReplaceSection:
		sectionMarkdown := extractMarkdownSectionByHeading(preview, goal)
		if sectionMarkdown == "" {
			sectionMarkdown = renderProposalSectionMarkdown(plan, template, diagramRefs)
		}
		op = markdownPatchOperation{
			Op:       models.DocumentProposalOpReplaceSection,
			Heading:  goal,
			Markdown: sectionMarkdown,
		}
	case models.DocumentProposalOpReplaceRange:
		// agent 输出当作"选区替换片段"；范围由 plan_json.selection_anchor 锚定（后端拥有）
		anchor := parsePlanSelectionAnchor(plan.PlanJSON)
		replacement := strings.TrimSpace(preview)
		op = markdownPatchOperation{
			Op:       models.DocumentProposalOpReplaceRange,
			Markdown: replacement,
			Anchor:   anchor,
		}
		// 越界兜底：无锚点 / agent 输出疑似整篇或包裹前后文 → 冲突，交用户重选
		if anchor == nil || rangeReplacementOverreach(replacement, *anchor) {
			patch := markdownPatchDocument{Format: markdownPatchFormatV1, Operations: []markdownPatchOperation{op}}
			return patch, preview, ErrProposalConflict
		}
	default:
		op = markdownPatchOperation{
			Op:       models.DocumentProposalOpReplaceDocument,
			Markdown: strings.TrimSpace(preview),
		}
	}

	patch := markdownPatchDocument{
		Format:     markdownPatchFormatV1,
		Operations: []markdownPatchOperation{op},
	}
	nextMarkdown, err := applyMarkdownPatchDocument(baseMarkdown, patch)
	if err != nil {
		return patch, preview, err
	}
	return patch, nextMarkdown, nil
}

func applyProposalMarkdownPatch(baseMarkdown, patchJSON, previewMarkdown string) (string, error) {
	patch, ok, err := markdownPatchFromPatchJSON(patchJSON)
	if err != nil {
		return "", err
	}
	if !ok {
		return previewMarkdown, nil
	}
	return applyMarkdownPatchDocument(baseMarkdown, *patch)
}

func stripDocAgentConversationalPreamble(markdown string) string {
	trimmed := strings.TrimSpace(markdown)
	if trimmed == "" || !hasDocAgentConversationalPreamble(trimmed) {
		return trimmed
	}

	lines := splitMarkdownLines(trimmed)
	for i, line := range lines {
		if _, _, ok := parseATXHeading(line); ok {
			return strings.TrimSpace(strings.Join(lines[i:], "\n"))
		}
	}
	return trimmed
}

func hasDocAgentConversationalPreamble(markdown string) bool {
	trimmed := strings.TrimSpace(markdown)
	if trimmed == "" || strings.HasPrefix(trimmed, "#") {
		return false
	}
	first := trimmed
	if idx := strings.Index(first, "\n\n"); idx >= 0 {
		first = first[:idx]
	}
	first = truncateString(first, 600)
	lower := strings.ToLower(first)
	for _, prefix := range []string{
		"好的", "好，", "好,", "当然", "没问题", "遵照您的指示", "以下是", "下面是",
		"sure", "certainly", "here is", "here's", "i will", "i'll",
	} {
		if strings.HasPrefix(lower, strings.ToLower(prefix)) {
			return true
		}
	}
	return strings.Contains(first, "我将") &&
		(strings.Contains(first, "遵照") || strings.Contains(first, "根据您") || strings.Contains(first, "作为"))
}

func markdownPatchFromPatchJSON(raw string) (*markdownPatchDocument, bool, error) {
	var payload struct {
		MarkdownPatch *markdownPatchDocument `json:"markdown_patch"`
	}
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		return nil, false, ErrInvalidRequest
	}
	if payload.MarkdownPatch == nil {
		return nil, false, nil
	}
	if payload.MarkdownPatch.Format != markdownPatchFormatV1 || len(payload.MarkdownPatch.Operations) == 0 {
		return nil, false, nil
	}
	return payload.MarkdownPatch, true, nil
}

func applyMarkdownPatchDocument(baseMarkdown string, patch markdownPatchDocument) (string, error) {
	// replace_range（byte-preserving，codex 复审 P0）：在原始 base 上 splice，
	// 不做全局 TrimSpace（否则会改动选区外字节/首尾空白），只 trim 替换片段。
	if len(patch.Operations) == 1 && patch.Operations[0].Op == models.DocumentProposalOpReplaceRange {
		op := patch.Operations[0]
		if op.Anchor == nil {
			return "", ErrProposalConflict
		}
		start, end, err := resolveTextAnchor(baseMarkdown, *op.Anchor)
		if err != nil {
			return "", err
		}
		return spliceText(baseMarkdown, start, end, strings.TrimSpace(op.Markdown)), nil
	}
	next := strings.TrimSpace(baseMarkdown)
	for _, op := range patch.Operations {
		markdown := strings.TrimSpace(op.Markdown)
		switch op.Op {
		case models.DocumentProposalOpReplaceDocument:
			next = markdown
		case models.DocumentProposalOpAppendSection:
			if next == "" {
				next = markdown
			} else if markdown != "" {
				next = strings.TrimRight(next, "\n") + "\n\n" + markdown
			}
		case models.DocumentProposalOpReplaceSection:
			replaced, ok := replaceMarkdownSection(next, op.Heading, markdown)
			if !ok {
				return "", ErrProposalConflict
			}
			next = replaced
		case models.DocumentProposalOpReplaceRange:
			if op.Anchor == nil {
				return "", ErrProposalConflict
			}
			// 在当前 markdown 上重解析锚点（base 一致才会唯一匹配）；splice 选区
			start, end, err := resolveTextAnchor(next, *op.Anchor)
			if err != nil {
				return "", err
			}
			next = spliceText(next, start, end, markdown)
		default:
			return "", ErrInvalidRequest
		}
	}
	return next, nil
}

func appendSectionMarkdownFromPreview(baseMarkdown, preview string) string {
	base := strings.TrimSpace(baseMarkdown)
	full := strings.TrimSpace(preview)
	if base == "" || full == "" || !strings.HasPrefix(full, base) {
		return ""
	}
	return strings.TrimSpace(strings.TrimPrefix(full, base))
}

func ensureSectionMarkdown(heading, markdown string) string {
	markdown = strings.TrimSpace(markdown)
	if markdown == "" {
		return "## " + heading
	}
	if strings.HasPrefix(markdown, "#") {
		return markdown
	}
	return "## " + heading + "\n\n" + markdown
}
