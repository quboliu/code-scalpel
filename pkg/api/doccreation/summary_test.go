package doccreation

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// 红线 1：哈希门控——有匹配摘要为 fresh；缺失或正文变化为 not fresh。
func TestDocumentSummaryFreshGate(t *testing.T) {
	body := "# 标题\n\n这是正文第一段。"
	hash := documentSummaryHash(body)

	withSummary := models.Document{
		Markdown:    body,
		Attachments: `{"summary":"AI 摘要","summary_source_hash":"` + hash + `"}`,
	}
	if !documentSummaryFresh(withSummary) {
		t.Fatal("expected fresh when summary present and hash matches")
	}

	staleHash := withSummary
	staleHash.Markdown = body + "\n\n新增一段，正文变了。"
	if documentSummaryFresh(staleHash) {
		t.Fatal("expected not fresh when markdown changed (hash mismatch)")
	}

	noSummary := models.Document{Markdown: body, Attachments: `{"structure":"x"}`}
	if documentSummaryFresh(noSummary) {
		t.Fatal("expected not fresh when no summary cached")
	}

	emptyAttach := models.Document{Markdown: body, Attachments: "{}"}
	if documentSummaryFresh(emptyAttach) {
		t.Fatal("expected not fresh for empty attachments")
	}
}

// 红线 2：写摘要必须保留 structure/format/reasoning 等其余键，只覆写 summary 两键。
func TestMergeSummaryAttachmentsPreservesOtherKeys(t *testing.T) {
	raw := `{"structure":"结构内容","format":"格式内容","reasoning":"推理内容"}`
	merged, err := mergeSummaryAttachments(raw, "新摘要", "deadbeef")
	if err != nil {
		t.Fatalf("merge err: %v", err)
	}
	var m map[string]string
	if err := json.Unmarshal([]byte(merged), &m); err != nil {
		t.Fatalf("unmarshal merged: %v", err)
	}
	for _, k := range []string{"structure", "format", "reasoning"} {
		if m[k] == "" {
			t.Fatalf("expected key %q preserved, got merged=%s", k, merged)
		}
	}
	if m["summary"] != "新摘要" {
		t.Fatalf("expected summary overwritten, got %q", m["summary"])
	}
	if m["summary_source_hash"] != "deadbeef" {
		t.Fatalf("expected hash written, got %q", m["summary_source_hash"])
	}

	// 覆写已有 summary：二次合并仍保留其余键、更新 summary。
	merged2, err := mergeSummaryAttachments(merged, "更新摘要", "cafe")
	if err != nil {
		t.Fatalf("merge2 err: %v", err)
	}
	if err := json.Unmarshal([]byte(merged2), &m); err != nil {
		t.Fatalf("unmarshal merged2: %v", err)
	}
	if m["structure"] != "结构内容" || m["summary"] != "更新摘要" || m["summary_source_hash"] != "cafe" {
		t.Fatalf("second merge wrong: %s", merged2)
	}
}

// 损坏的 attachments 不应导致摘要写入失败（重建为只含 summary 两键）。
func TestMergeSummaryAttachmentsHandlesCorruptInput(t *testing.T) {
	merged, err := mergeSummaryAttachments("not-json", "摘要", "h1")
	if err != nil {
		t.Fatalf("merge err: %v", err)
	}
	if !strings.Contains(merged, "摘要") || !strings.Contains(merged, "h1") {
		t.Fatalf("expected summary rebuilt from corrupt input, got %s", merged)
	}
}

// 红线 3：展示摘要优先 AI，缺失降级正文首段。
func TestDocumentDisplaySummaryFallback(t *testing.T) {
	withAI := models.Document{
		Markdown:    "# 标题\n\n首段内容。",
		Attachments: `{"summary":"AI 生成摘要"}`,
	}
	if got := documentDisplaySummary(withAI); got != "AI 生成摘要" {
		t.Fatalf("expected AI summary, got %q", got)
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
