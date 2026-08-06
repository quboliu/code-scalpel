package doccollection

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestPreviewContentHashChangesWithTitleAndBody(t *testing.T) {
	base := previewContentHash("t", "body")
	if base != previewContentHash("t", "body") {
		t.Fatal("同输入 hash 必须稳定")
	}
	if base == previewContentHash("t2", "body") {
		t.Fatal("标题变更必须改变 hash（标题参与摘要 prompt）")
	}
	if base == previewContentHash("t", "body2") {
		t.Fatal("正文变更必须改变 hash")
	}
}

func TestPreviewCacheLookupHitAndMiss(t *testing.T) {
	entry := previewCacheEntry{
		ContentHash:   "h1",
		Summary:       "缓存摘要",
		SummarySource: "llm",
		Images:        []DocumentPreviewImage{{Index: 1, URL: "a.png", Description: "图一"}},
		GeneratedAt:   time.Now().UTC(),
	}
	raw, _ := json.Marshal(map[string]previewCachePayload{previewCacheKey: {Entries: []previewCacheEntry{entry}}})

	if got := previewCacheLookup(string(raw), "h1"); got == nil || got.Summary != "缓存摘要" || len(got.Images) != 1 {
		t.Fatalf("hash 匹配必须命中并带回完整产物，got=%+v", got)
	}
	if previewCacheLookup(string(raw), "h2") != nil {
		t.Fatal("hash 不匹配（内容已编辑）必须 miss")
	}
	if previewCacheLookup("{}", "h1") != nil {
		t.Fatal("无缓存键必须 miss")
	}
	if previewCacheLookup("not-json", "h1") != nil {
		t.Fatal("attachments 脏数据必须按无缓存处理，不得 panic")
	}
}

func TestPreviewCacheShouldStoreRejectsDegradedResults(t *testing.T) {
	cases := []struct {
		source   string
		enrichOK bool
		want     bool
	}{
		{"llm", true, true},
		{"attachment", true, true},
		{"empty", true, true},
		{"heuristic", true, false}, // LLM 失败/不可用的降级摘要不得钉进缓存
		{"llm", false, false},      // 图片说明补全失败不得钉进缓存
		{"", true, false},
	}
	for _, c := range cases {
		if got := previewCacheShouldStore(c.source, c.enrichOK); got != c.want {
			t.Fatalf("shouldStore(%q, %v) = %v, want %v", c.source, c.enrichOK, got, c.want)
		}
	}
}

func TestPreviewCacheUpsertPatchLRU2(t *testing.T) {
	// 空 attachments → 单条
	patch, ok := previewCacheUpsertPatch("{}", previewCacheEntry{ContentHash: "live-1", Summary: "s1"})
	if !ok {
		t.Fatal("正常条目必须可写回")
	}

	// live + snapshot 两个内容版本共存（公开访客与 owner 各占一条）
	patch, ok = previewCacheUpsertPatch(wrapAttachments(t, patch), previewCacheEntry{ContentHash: "snap-1", Summary: "s2"})
	if !ok {
		t.Fatal("第二条必须可写回")
	}
	entries := entriesOf(t, patch)
	if len(entries) != 2 || entries[0].ContentHash != "snap-1" || entries[1].ContentHash != "live-1" {
		t.Fatalf("两版本必须共存且新条目在头部，got=%+v", entries)
	}

	// 编辑后新 live hash 挤出最旧条目，容量恒为 2
	patch, _ = previewCacheUpsertPatch(wrapAttachments(t, patch), previewCacheEntry{ContentHash: "live-2", Summary: "s3"})
	entries = entriesOf(t, patch)
	if len(entries) != 2 || entries[0].ContentHash != "live-2" || entries[1].ContentHash != "snap-1" {
		t.Fatalf("LRU-2 必须挤出最旧条目，got=%+v", entries)
	}

	// 同 hash 重写去重（并发 miss 双算场景）
	patch, _ = previewCacheUpsertPatch(wrapAttachments(t, patch), previewCacheEntry{ContentHash: "live-2", Summary: "s3b"})
	entries = entriesOf(t, patch)
	if len(entries) != 2 || entries[0].Summary != "s3b" {
		t.Fatalf("同 hash 重写必须去重并取新值，got=%+v", entries)
	}
}

func TestPreviewCacheUpsertPatchSizeGuard(t *testing.T) {
	huge := previewCacheEntry{
		ContentHash: "h",
		Summary:     strings.Repeat("长", previewCacheMaxBytes),
	}
	if _, ok := previewCacheUpsertPatch("{}", huge); ok {
		t.Fatal("超过大小护栏的产物不得写回")
	}
}

func TestPreviewCacheUpsertPatchPreservesOtherAttachmentKeys(t *testing.T) {
	// patch 只应含 preview_cache 键：PatchDocumentAttachments 用 jsonb || 合并，
	// 不得把 attachments 其它键（如手工 ai_summary）带进 patch 造成覆盖。
	patch, ok := previewCacheUpsertPatch(`{"ai_summary":"手工摘要","preview_cache":{"entries":[]}}`, previewCacheEntry{ContentHash: "h1"})
	if !ok {
		t.Fatal("必须可写回")
	}
	var data map[string]json.RawMessage
	if err := json.Unmarshal([]byte(patch), &data); err != nil {
		t.Fatalf("patch 必须是合法 JSON: %v", err)
	}
	if len(data) != 1 {
		t.Fatalf("patch 只能包含 preview_cache 一个键，got keys=%d", len(data))
	}
	if _, ok := data[previewCacheKey]; !ok {
		t.Fatal("patch 缺少 preview_cache 键")
	}
}

func TestEnrichDocumentPreviewImagesTerminalSemantics(t *testing.T) {
	svc := &Service{} // llm 为 nil
	doc := &models.Document{}

	if !svc.enrichDocumentPreviewImages(context.Background(), doc, nil) {
		t.Fatal("无图片＝无事可做，必须是终态 true")
	}
	full := []DocumentPreviewImage{{Index: 1, DescriptionSource: "caption"}}
	if !svc.enrichDocumentPreviewImages(context.Background(), doc, full) {
		t.Fatal("全部图片已有说明，必须是终态 true")
	}
	gap := []DocumentPreviewImage{{Index: 1, DescriptionSource: "empty"}}
	if svc.enrichDocumentPreviewImages(context.Background(), doc, gap) {
		t.Fatal("有缺口但 LLM 不可用，必须是非终态 false（不缓存，LLM 恢复后升级）")
	}
}

func wrapAttachments(t *testing.T, patch string) string {
	t.Helper()
	// 模拟 PatchDocumentAttachments 的 jsonb || 合并结果（本场景 patch 即全量键）。
	return patch
}

func entriesOf(t *testing.T, patch string) []previewCacheEntry {
	t.Helper()
	var data map[string]previewCachePayload
	if err := json.Unmarshal([]byte(patch), &data); err != nil {
		t.Fatalf("解析 patch 失败: %v", err)
	}
	return data[previewCacheKey].Entries
}
