package doccreation

import (
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// 红线 1：哈希门控——有匹配摘要(标题+正文)为 fresh；缺失/正文变/标题变为 not fresh。
func TestDocumentSummaryFreshGate(t *testing.T) {
	title := "我的标题"
	body := "# 标题\n\n这是正文第一段。"
	hash := documentSummaryHash(title, body)

	withSummary := models.Document{
		Title:       title,
		Markdown:    body,
		Attachments: `{"summary":"AI 摘要","summary_source_hash":"` + hash + `"}`,
	}
	if !documentSummaryFresh(withSummary) {
		t.Fatal("expected fresh when summary present and hash matches")
	}

	bodyChanged := withSummary
	bodyChanged.Markdown = body + "\n\n新增一段，正文变了。"
	if documentSummaryFresh(bodyChanged) {
		t.Fatal("expected not fresh when markdown changed (hash mismatch)")
	}

	titleChanged := withSummary
	titleChanged.Title = "改了标题"
	if documentSummaryFresh(titleChanged) {
		t.Fatal("expected not fresh when title changed (hash covers title)")
	}

	noSummary := models.Document{Title: title, Markdown: body, Attachments: `{"structure":"x"}`}
	if documentSummaryFresh(noSummary) {
		t.Fatal("expected not fresh when no summary cached")
	}

	emptyAttach := models.Document{Title: title, Markdown: body, Attachments: "{}"}
	if documentSummaryFresh(emptyAttach) {
		t.Fatal("expected not fresh for empty attachments")
	}
}

// 红线 2：展示摘要——fresh 时用 AI，stale/缺失降级正文首段。
func TestDocumentDisplaySummaryFallback(t *testing.T) {
	freshTitle, freshBody := "标题", "# 标题\n\n首段内容。"
	withFreshAI := models.Document{
		Title:       freshTitle,
		Markdown:    freshBody,
		Attachments: `{"summary":"AI 生成摘要","summary_source_hash":"` + documentSummaryHash(freshTitle, freshBody) + `"}`,
	}
	if got := documentDisplaySummary(withFreshAI); got != "AI 生成摘要" {
		t.Fatalf("expected fresh AI summary, got %q", got)
	}

	// 评审 P1：摘要存在但哈希不符（生成期间正文已变）→ 必须降级，不展示陈旧摘要。
	staleAI := withFreshAI
	staleAI.Markdown = freshBody + "\n\n正文后来改了。"
	if got := documentDisplaySummary(staleAI); got == "AI 生成摘要" {
		t.Fatalf("expected stale AI summary to degrade to fallback, got AI summary")
	}

	noAI := models.Document{
		Markdown:    "这是首段，应作为降级摘要。\n\n第二段。",
		Attachments: "{}",
	}
	// 降级路径必须委托给既有 documentCatalogueSummary，行为完全一致。
	if got, want := documentDisplaySummary(noAI), documentCatalogueSummary(noAI); got != want {
		t.Fatalf("fallback should delegate to documentCatalogueSummary: got %q want %q", got, want)
	}
	if !strings.Contains(documentDisplaySummary(noAI), "这是首段") {
		t.Fatalf("expected first-paragraph fallback content, got %q", documentDisplaySummary(noAI))
	}
}
