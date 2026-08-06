package doccreation

import (
	"context"
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// 本文件承接 202607160953 写作范式收编后仍被 summary / source_documents
// 活用的通用 LLM 与文本 helper（原散落在 distill 家族文件中，家族已随旧系统删除）。

func (s *Service) completeRawLLMWithModel(ctx context.Context, systemPrompt, userPrompt string) (string, string, error) {
	if s.llm == nil || !s.llm.Available() {
		return "", "", ErrDocLLMUnavailable
	}
	model := s.llmModel
	if model == "" {
		model = "deepseek-chat"
	}
	result, err := s.llm.Complete(ctx, DocumentCompletionRequest{
		Model:        model,
		SystemPrompt: systemPrompt,
		UserPrompt:   userPrompt,
	})
	if err != nil {
		return "", "", fmt.Errorf("%w: %v", ErrDocLLMFailed, err)
	}
	if result == nil || strings.TrimSpace(result.Content) == "" {
		return "", "", fmt.Errorf("%w: empty response", ErrDocLLMFailed)
	}
	resultModel := result.Model
	if resultModel == "" {
		resultModel = model
	}
	return strings.TrimSpace(result.Content), resultModel, nil
}

func stripMarkdownFence(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	lines := strings.Split(trimmed, "\n")
	if len(lines) < 2 {
		return trimmed
	}
	first := strings.TrimSpace(lines[0])
	last := strings.TrimSpace(lines[len(lines)-1])
	if isMarkdownFenceStart(first, "```") && isFenceClose(last, "```") {
		return strings.TrimSpace(strings.Join(lines[1:len(lines)-1], "\n"))
	}
	if isMarkdownFenceStart(first, "~~~") && isFenceClose(last, "~~~") {
		return strings.TrimSpace(strings.Join(lines[1:len(lines)-1], "\n"))
	}
	return trimmed
}

func isMarkdownFenceStart(line, marker string) bool {
	if !strings.HasPrefix(line, marker) {
		return false
	}
	rest := strings.TrimSpace(strings.TrimPrefix(line, marker))
	return rest == "" || strings.EqualFold(rest, "markdown") || strings.EqualFold(rest, "md")
}

func isFenceClose(line, marker string) bool {
	return line == marker
}

func emptyAsUnset(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return "未提供"
	}
	return value
}

// documentCatalogueSummary 取正文首个非空段作候选摘要（AI 摘要不新鲜时的降级源）。
func documentCatalogueSummary(doc models.Document) string {
	text := strings.TrimSpace(doc.Markdown)
	if text == "" {
		return "未提供"
	}
	for _, part := range strings.Split(text, "\n\n") {
		part = strings.TrimSpace(part)
		if part != "" {
			return truncateWithMarker(part, 500)
		}
	}
	return truncateWithMarker(text, 500)
}

func truncateWithMarker(value string, max int) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return "未抽取"
	}
	if max <= 0 {
		return ""
	}
	if len([]rune(value)) <= max {
		return value
	}
	return truncateString(value, max) + "\n\n[…内容超长，已截断…]"
}
