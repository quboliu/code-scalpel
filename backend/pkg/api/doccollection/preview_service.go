package doccollection

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/url"
	"path"
	"regexp"
	"sort"
	"strings"
	"time"
	"unicode"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

var (
	markdownImageRE  = regexp.MustCompile(`!\[([^\]]*)\]\(([^\n)]*)\)`)
	obsidianImageRE  = regexp.MustCompile(`!\[\[([^\]]+)\]\]`)
	markdownLinkRE   = regexp.MustCompile(`\[([^\]]+)\]\([^)]+\)`)
	markdownImageCut = regexp.MustCompile(`!\[[^\]]*\]\([^)]+\)`)
	htmlTagRE        = regexp.MustCompile(`<[^>]+>`)
)

// GetDocumentPreview returns the reading-only preview metadata for a document.
// It reuses GetDocument so owner/collaborator/public snapshot visibility stays
// exactly aligned with GET /documents/:id.
//
// 懒解析缓存（task 202607110513）：产物按内容指纹缓存在 attachments.preview_cache，
// 命中即毫秒级返回；miss 现算并在产物可信（非降级）时写回。
func (s *Service) GetDocumentPreview(ctx context.Context, documentID, userID uuid.UUID) (*DocumentPreviewResponse, error) {
	doc, err := s.GetDocument(documentID, userID)
	if err != nil {
		return nil, err
	}

	contentHash := previewContentHash(doc.Title, doc.Markdown)
	if entry := previewCacheLookup(doc.Attachments, contentHash); entry != nil {
		summary, source := entry.Summary, entry.SummarySource
		// 手工放置的 attachments 摘要永远最高优先——缓存生成后再放置也立即生效。
		if manual := summaryFromAttachments(doc.Attachments); manual != "" {
			summary, source = manual, "attachment"
		}
		images := entry.Images
		if images == nil {
			images = []DocumentPreviewImage{}
		}
		return &DocumentPreviewResponse{
			Summary:       summary,
			SummarySource: source,
			Images:        images,
			Cached:        true,
		}, nil
	}

	summary, source := s.documentPreviewSummary(ctx, doc)
	images := extractDocumentPreviewImages(doc.Markdown)
	enrichOK := s.enrichDocumentPreviewImages(ctx, doc, images)
	if previewCacheShouldStore(source, enrichOK) {
		s.persistPreviewCache(ctx, doc, previewCacheEntry{
			ContentHash:   contentHash,
			Summary:       summary,
			SummarySource: source,
			Images:        images,
			GeneratedAt:   time.Now().UTC(),
		})
	}
	return &DocumentPreviewResponse{
		Summary:       summary,
		SummarySource: source,
		Images:        images,
	}, nil
}

func (s *Service) documentPreviewSummary(ctx context.Context, doc *models.Document) (string, string) {
	if summary := summaryFromAttachments(doc.Attachments); summary != "" {
		return summary, "attachment"
	}

	body := strings.TrimSpace(doc.Markdown)
	if body == "" {
		return "", "empty"
	}

	if s.llm != nil && s.llm.Available() {
		llmCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
		defer cancel()

		promptBody := truncateRunes(body, 12000)
		model := s.llmModel
		if model == "" {
			model = "deepseek-chat"
		}
		res, err := s.llm.Complete(llmCtx, generationruntime.CompletionRequest{
			Model:        model,
			SystemPrompt: "你是文档预览摘要器。请用中文输出 2-3 句紧凑摘要，只概括正文信息，不要列表、标题、Markdown 或额外解释。",
			UserPrompt:   fmt.Sprintf("文档标题：%s\n\n正文：\n%s", doc.Title, promptBody),
		})
		if err != nil {
			slog.Warn("document preview summary LLM failed, using heuristic",
				"document_id", doc.ID, "error", err)
		} else if summary := normalizeLLMSummary(res.Content); summary != "" {
			return truncateRunes(summary, 420), "llm"
		}
	}

	if summary := heuristicDocumentSummary(body, 420); summary != "" {
		return summary, "heuristic"
	}
	return "", "empty"
}

func summaryFromAttachments(raw string) string {
	var data map[string]any
	if err := jsonUnmarshalObject(raw, &data); err != nil {
		return ""
	}
	for _, key := range []string{"ai_summary", "summary", "document_summary", "preview_summary"} {
		value, ok := data[key]
		if !ok {
			continue
		}
		if summary := stringValue(value); summary != "" {
			return truncateRunes(cleanMarkdownInline(summary), 420)
		}
	}
	return ""
}

func stringValue(value any) string {
	switch typed := value.(type) {
	case string:
		return strings.TrimSpace(typed)
	case map[string]any:
		for _, key := range []string{"summary", "text", "content", "markdown"} {
			if nested, ok := typed[key]; ok {
				if text := stringValue(nested); text != "" {
					return text
				}
			}
		}
	case []any:
		parts := make([]string, 0, len(typed))
		for _, item := range typed {
			if text := stringValue(item); text != "" {
				parts = append(parts, text)
			}
		}
		return strings.Join(parts, " ")
	}
	return ""
}

func jsonUnmarshalObject(raw string, target *map[string]any) error {
	raw = strings.TrimSpace(raw)
	if raw == "" || raw == "{}" {
		return fmt.Errorf("empty object")
	}
	return json.Unmarshal([]byte(raw), target)
}

func extractDocumentPreviewImages(markdown string) []DocumentPreviewImage {
	lines := normalizeMarkdownLines(markdown)
	images := make([]DocumentPreviewImage, 0)
	inFence := false

	for lineIndex, line := range lines {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "```") || strings.HasPrefix(trimmed, "~~~") {
			inFence = !inFence
			continue
		}
		if inFence {
			continue
		}

		candidates := imageCandidatesInLine(line)
		for _, candidate := range candidates {
			caption := firstNonEmpty(candidate.title, figureCaptionAfter(lines, lineIndex))
			description, source := imageDescription(candidate, caption, nearbyImageText(lines, lineIndex))
			images = append(images, DocumentPreviewImage{
				Index:             len(images) + 1,
				URL:               candidate.url,
				Alt:               candidate.alt,
				Title:             candidate.title,
				Caption:           caption,
				Description:       description,
				DescriptionSource: source,
			})
		}
	}

	return images
}

type documentPreviewImageCandidate struct {
	start int
	url   string
	alt   string
	title string
}

func imageCandidatesInLine(line string) []documentPreviewImageCandidate {
	candidates := make([]documentPreviewImageCandidate, 0)
	for _, match := range markdownImageRE.FindAllStringSubmatchIndex(line, -1) {
		alt := line[match[2]:match[3]]
		rawDest := line[match[4]:match[5]]
		dest, title := parseMarkdownImageDestination(rawDest)
		if dest == "" {
			continue
		}
		candidates = append(candidates, documentPreviewImageCandidate{
			start: match[0],
			url:   dest,
			alt:   cleanMarkdownInline(alt),
			title: cleanMarkdownInline(title),
		})
	}

	for _, match := range obsidianImageRE.FindAllStringSubmatchIndex(line, -1) {
		raw := line[match[2]:match[3]]
		dest, caption := parseObsidianImage(raw)
		if dest == "" {
			continue
		}
		candidates = append(candidates, documentPreviewImageCandidate{
			start: match[0],
			url:   dest,
			alt:   caption,
			title: caption,
		})
	}

	sort.SliceStable(candidates, func(i, j int) bool {
		return candidates[i].start < candidates[j].start
	})
	return candidates
}

func parseMarkdownImageDestination(raw string) (string, string) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "", ""
	}

	dest := raw
	title := ""
	if strings.HasSuffix(raw, `"`) {
		if idx := strings.LastIndex(raw[:len(raw)-1], `"`); idx > 0 {
			dest = strings.TrimSpace(raw[:idx])
			title = raw[idx+1 : len(raw)-1]
		}
	} else if strings.HasSuffix(raw, `'`) {
		if idx := strings.LastIndex(raw[:len(raw)-1], `'`); idx > 0 {
			dest = strings.TrimSpace(raw[:idx])
			title = raw[idx+1 : len(raw)-1]
		}
	}
	dest = strings.Trim(dest, "<>")
	return strings.TrimSpace(dest), strings.TrimSpace(title)
}

func parseObsidianImage(raw string) (string, string) {
	parts := strings.Split(raw, "|")
	dest := strings.TrimSpace(parts[0])
	if dest == "" {
		return "", ""
	}
	caption := ""
	for _, part := range parts[1:] {
		part = strings.TrimSpace(part)
		if part == "" || looksLikeImageSize(part) {
			continue
		}
		caption = part
		break
	}
	return dest, cleanMarkdownInline(caption)
}

func figureCaptionAfter(lines []string, imageLine int) string {
	for offset := 1; offset <= 3 && imageLine+offset < len(lines); offset++ {
		line := strings.TrimSpace(lines[imageLine+offset])
		if line == "" {
			continue
		}
		cleaned := cleanMarkdownInline(line)
		lower := strings.ToLower(cleaned)
		if strings.HasPrefix(cleaned, "图") ||
			strings.HasPrefix(lower, "figure") ||
			strings.HasPrefix(lower, "fig.") {
			return cleaned
		}
		if isWrappedByEmphasis(line) {
			return cleaned
		}
		break
	}
	return ""
}

func nearbyImageText(lines []string, imageLine int) string {
	for _, idx := range []int{imageLine - 1, imageLine + 1, imageLine - 2, imageLine + 2} {
		if idx < 0 || idx >= len(lines) {
			continue
		}
		line := strings.TrimSpace(lines[idx])
		if line == "" || strings.HasPrefix(line, "#") || markdownImageCut.MatchString(line) {
			continue
		}
		cleaned := cleanMarkdownInline(line)
		if cleaned != "" {
			return truncateRunes(cleaned, 220)
		}
	}
	return ""
}

func imageDescription(candidate documentPreviewImageCandidate, caption, nearby string) (string, string) {
	if caption != "" {
		return caption, "caption"
	}
	if candidate.alt != "" {
		return candidate.alt, "alt"
	}
	if nearby != "" {
		return nearby, "nearby_text"
	}
	if name := readableImageName(candidate.url); name != "" {
		return name, "filename"
	}
	return "", "empty"
}

// enrichDocumentPreviewImages 为缺少说明的图片补 LLM 描述。返回值表示补全是否
// 处于「终态」：无事可做或 LLM 成功为 true；LLM 不可用/失败为 false——调用方据此
// 决定产物是否可缓存（劣质中间态不落盘，LLM 恢复后自动升级）。
func (s *Service) enrichDocumentPreviewImages(ctx context.Context, doc *models.Document, images []DocumentPreviewImage) bool {
	if len(images) == 0 {
		return true
	}
	targets := make([]DocumentPreviewImage, 0)
	for _, image := range images {
		if image.DescriptionSource == "empty" || image.DescriptionSource == "filename" {
			targets = append(targets, image)
		}
	}
	if len(targets) == 0 {
		return true
	}
	if s.llm == nil || !s.llm.Available() {
		return false
	}

	payload, _ := json.Marshal(targetsToPromptImages(targets))

	llmCtx, cancel := context.WithTimeout(ctx, 45*time.Second)
	defer cancel()
	model := s.llmModel
	if model == "" {
		model = "deepseek-chat"
	}

	// TODO: 视觉模型配置完成后，把图片视觉描述作为正文上下文抽取的补充输入，
	// 再由这里合并判断最终 description。
	res, err := s.llm.Complete(llmCtx, generationruntime.CompletionRequest{
		Model:        model,
		SystemPrompt: "你是文章图片说明提取器。只基于给定原文和图片 URL/alt/title，为缺少说明的图片补一条中文说明。严格输出 JSON：{\"images\":[{\"index\":1,\"description\":\"...\"}]}。不要输出 Markdown。",
		UserPrompt: fmt.Sprintf(
			"文档标题：%s\n\n待补充图片：%s\n\n原文上下文：\n%s",
			doc.Title,
			string(payload),
			truncateRunes(doc.Markdown, 10000),
		),
	})
	if err != nil {
		slog.Warn("document preview image description LLM failed",
			"document_id", doc.ID, "error", err)
		return false
	}

	var parsed struct {
		Images []struct {
			Index       int    `json:"index"`
			Description string `json:"description"`
		} `json:"images"`
	}
	if err := json.Unmarshal([]byte(stripJSONFence(res.Content)), &parsed); err != nil {
		slog.Warn("document preview image description LLM returned invalid JSON",
			"document_id", doc.ID, "error", err)
		return false
	}

	descriptions := make(map[int]string, len(parsed.Images))
	for _, item := range parsed.Images {
		description := cleanMarkdownInline(item.Description)
		if item.Index > 0 && description != "" {
			descriptions[item.Index] = truncateRunes(description, 260)
		}
	}
	for i := range images {
		if description := descriptions[images[i].Index]; description != "" {
			images[i].Description = description
			images[i].DescriptionSource = "llm_context"
		}
	}
	// LLM 调用成功即为终态：模型未回覆的个别图片保持提取值，不视为失败。
	return true
}

func targetsToPromptImages(images []DocumentPreviewImage) []struct {
	Index int    `json:"index"`
	URL   string `json:"url"`
	Alt   string `json:"alt,omitempty"`
	Title string `json:"title,omitempty"`
} {
	out := make([]struct {
		Index int    `json:"index"`
		URL   string `json:"url"`
		Alt   string `json:"alt,omitempty"`
		Title string `json:"title,omitempty"`
	}, 0, len(images))
	for _, image := range images {
		out = append(out, struct {
			Index int    `json:"index"`
			URL   string `json:"url"`
			Alt   string `json:"alt,omitempty"`
			Title string `json:"title,omitempty"`
		}{
			Index: image.Index,
			URL:   image.URL,
			Alt:   image.Alt,
			Title: image.Title,
		})
	}
	return out
}

func heuristicDocumentSummary(markdown string, limit int) string {
	lines := normalizeMarkdownLines(markdown)
	paragraph := make([]string, 0, 4)
	inFence := false
	flush := func() string {
		if len(paragraph) == 0 {
			return ""
		}
		return truncateRunes(cleanMarkdownInline(strings.Join(paragraph, " ")), limit)
	}

	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "```") || strings.HasPrefix(trimmed, "~~~") {
			inFence = !inFence
			continue
		}
		if inFence || trimmed == "" {
			if summary := flush(); summary != "" {
				return summary
			}
			paragraph = paragraph[:0]
			continue
		}
		if strings.HasPrefix(trimmed, "#") || strings.HasPrefix(trimmed, "|") || markdownImageCut.MatchString(trimmed) {
			continue
		}
		paragraph = append(paragraph, trimmed)
	}
	return flush()
}

func cleanMarkdownInline(value string) string {
	value = strings.TrimSpace(value)
	value = htmlTagRE.ReplaceAllString(value, "")
	value = markdownImageCut.ReplaceAllString(value, "")
	value = markdownLinkRE.ReplaceAllString(value, "$1")
	value = strings.TrimSpace(value)
	value = strings.Trim(value, "*_`~")
	value = strings.TrimLeftFunc(value, func(r rune) bool {
		return unicode.IsSpace(r) || r == '>' || r == '-' || r == '*' || r == '+'
	})
	return strings.Join(strings.Fields(value), " ")
}

func normalizeLLMSummary(value string) string {
	return cleanMarkdownInline(stripJSONFence(value))
}

func stripJSONFence(value string) string {
	value = strings.TrimSpace(value)
	value = strings.TrimPrefix(value, "```json")
	value = strings.TrimPrefix(value, "```markdown")
	value = strings.TrimPrefix(value, "```md")
	value = strings.TrimPrefix(value, "```")
	value = strings.TrimSuffix(value, "```")
	return strings.TrimSpace(value)
}

func normalizeMarkdownLines(markdown string) []string {
	markdown = strings.ReplaceAll(markdown, "\r\n", "\n")
	markdown = strings.ReplaceAll(markdown, "\r", "\n")
	if markdown == "" {
		return nil
	}
	return strings.Split(markdown, "\n")
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return strings.TrimSpace(value)
		}
	}
	return ""
}

func truncateRunes(value string, limit int) string {
	value = strings.TrimSpace(value)
	if limit <= 0 {
		return value
	}
	runes := []rune(value)
	if len(runes) <= limit {
		return value
	}
	return strings.TrimSpace(string(runes[:limit])) + "..."
}

func looksLikeImageSize(value string) bool {
	value = strings.ToLower(strings.TrimSpace(value))
	if value == "" {
		return false
	}
	for _, r := range value {
		if !unicode.IsDigit(r) && r != 'x' && r != '*' {
			return false
		}
	}
	return strings.Contains(value, "x") || strings.Contains(value, "*")
}

func isWrappedByEmphasis(value string) bool {
	value = strings.TrimSpace(value)
	return (strings.HasPrefix(value, "*") && strings.HasSuffix(value, "*")) ||
		(strings.HasPrefix(value, "_") && strings.HasSuffix(value, "_"))
}

func readableImageName(rawURL string) string {
	parsed, err := url.Parse(rawURL)
	name := ""
	if err == nil && parsed.Path != "" {
		name = path.Base(parsed.Path)
	} else {
		name = path.Base(rawURL)
	}
	name = strings.TrimSpace(name)
	if name == "." || name == "/" || name == "" {
		return ""
	}
	name = strings.TrimSuffix(name, path.Ext(name))
	name = strings.ReplaceAll(name, "-", " ")
	name = strings.ReplaceAll(name, "_", " ")
	return strings.Join(strings.Fields(name), " ")
}
