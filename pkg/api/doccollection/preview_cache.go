package doccollection

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"log/slog"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

/* 文章预览懒解析缓存（task 202607110513）：LLM 摘要与图片说明第一次算出后写回
   documents.attachments.preview_cache，之后按内容指纹直接命中，毫秒级返回。

   entries 是容量 2 的 LRU：owner/协作者看 live markdown、公开访客看 published
   snapshot markdown（applyPublishedSnapshotsForPublic 只替换 Markdown/Content，
   Attachments 恒为 live 行），两个内容版本各占一条，互不覆盖。文档编辑后旧
   live 条目被新条目自然挤出——失效不依赖任何写路径挂钩。 */

const (
	previewCacheKey        = "preview_cache"
	previewCacheMaxEntries = 2
	// 写回护栏：patch 序列化超限就放弃缓存，防止图片极多的文档把 attachments 撑爆。
	previewCacheMaxBytes = 256 * 1024
)

type previewCacheEntry struct {
	ContentHash   string                 `json:"content_hash"`
	Summary       string                 `json:"summary"`
	SummarySource string                 `json:"summary_source"`
	Images        []DocumentPreviewImage `json:"images"`
	GeneratedAt   time.Time              `json:"generated_at"`
}

type previewCachePayload struct {
	Entries []previewCacheEntry `json:"entries"`
}

// previewContentHash 是缓存失效锚。title 参与摘要 prompt，与正文一同进指纹。
func previewContentHash(title, markdown string) string {
	sum := sha256.Sum256([]byte(title + "\x00" + markdown))
	return hex.EncodeToString(sum[:])
}

func previewCachePayloadFrom(attachmentsRaw string) previewCachePayload {
	var payload previewCachePayload
	raw := strings.TrimSpace(attachmentsRaw)
	if raw == "" || raw == "{}" {
		return payload
	}
	var data map[string]json.RawMessage
	if err := json.Unmarshal([]byte(raw), &data); err != nil {
		return payload
	}
	cacheRaw, ok := data[previewCacheKey]
	if !ok {
		return payload
	}
	// 解析失败按无缓存处理（脏数据会被下一次写回原子覆盖掉）。
	_ = json.Unmarshal(cacheRaw, &payload)
	return payload
}

func previewCacheLookup(attachmentsRaw, contentHash string) *previewCacheEntry {
	if contentHash == "" {
		return nil
	}
	payload := previewCachePayloadFrom(attachmentsRaw)
	for i := range payload.Entries {
		if payload.Entries[i].ContentHash == contentHash {
			return &payload.Entries[i]
		}
	}
	return nil
}

// previewCacheShouldStore 决定产物是否值得钉进缓存：heuristic 是 LLM 失败/不可用
// 的降级摘要，不落缓存，LLM 恢复后下一次请求自动升级；图片说明补全失败同理。
func previewCacheShouldStore(summarySource string, enrichOK bool) bool {
	switch summarySource {
	case "llm", "attachment", "empty":
		return enrichOK
	default:
		return false
	}
}

// previewCacheUpsertPatch 生成 PatchDocumentAttachments 用的 key 级 patch：
// 新条目插头部，同 hash 去重，截断到容量上限。
func previewCacheUpsertPatch(attachmentsRaw string, entry previewCacheEntry) (string, bool) {
	existing := previewCachePayloadFrom(attachmentsRaw)
	entries := make([]previewCacheEntry, 0, previewCacheMaxEntries)
	entries = append(entries, entry)
	for _, item := range existing.Entries {
		if len(entries) >= previewCacheMaxEntries {
			break
		}
		if item.ContentHash == entry.ContentHash {
			continue
		}
		entries = append(entries, item)
	}
	patch, err := json.Marshal(map[string]previewCachePayload{previewCacheKey: {Entries: entries}})
	if err != nil || len(patch) > previewCacheMaxBytes {
		return "", false
	}
	return string(patch), true
}

func (s *Service) persistPreviewCache(ctx context.Context, doc *models.Document, entry previewCacheEntry) {
	patch, ok := previewCacheUpsertPatch(doc.Attachments, entry)
	if !ok {
		return
	}
	// 缓存是优化不是功能：写失败只告警，不影响本次响应。
	if err := s.repo.PatchDocumentAttachments(ctx, doc.ID, patch); err != nil {
		slog.Warn("document preview cache write failed", "document_id", doc.ID, "error", err)
	}
}
