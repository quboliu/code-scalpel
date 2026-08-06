# 02 现状分析 — 预览链路与半截缓存

## 调用链

```
前端 DocPreviewRail (react-query, staleTime 5min, 内存级)
  → GET /documents/:id/preview (pkg/api/doccollection/preview_handler.go)
  → Service.GetDocumentPreview (preview_service.go:33)
      → GetDocument(documentID, userID)        # 可见性对齐：owner/协作者=live，公开访客=published snapshot
      → documentPreviewSummary(ctx, doc)       # ① attachments 有 ai_summary/summary 等键 → 直接用（source=attachment）
                                               # ② 否则 LLM Complete（deepseek-chat，30s 超时）→ source=llm
                                               # ③ LLM 失败/不可用 → 启发式首段（source=heuristic）
      → extractDocumentPreviewImages(markdown) # 正则提取，便宜
      → enrichDocumentPreviewImages(ctx, ...)  # description 为 empty/filename 的图片 → LLM 批量补说明（45s 超时）
  → 返回 DocumentPreviewResponse{summary, summary_source, images}   # 任何 LLM 产物均不落盘
```

## 关键事实（已取证）

1. **每请求现算**：同一文档三次请求 2.2s / 2.9s / 2.9s，全 LLM 级；两次 summary 文本不同（随机性漂移）。
2. **半截缓存**：读取路径 `summaryFromAttachments()` 已支持从 `documents.attachments`（jsonb）读 `ai_summary`/`summary`/`document_summary`/`preview_summary`，命中即回——但 preview 链路从不写入，形同虚设（仅手工/其它链路放置时生效）。
3. **写入器现成**：`PatchDocumentAttachments`（repository_gorm.go:251）用 Postgres `attachments || ?::jsonb` 做 key 级原子合并，并发安全（ADR 0010）；service.go:880 已有使用先例。
4. **内容双版本**：`GetDocument` 对 owner/协作者回 live markdown；对公开访客走 `findPublishedDocumentForPublic` 回 published snapshot markdown。两版本 hash 不同。
5. **响应 DTO**：`DocumentPreviewResponse{Summary, SummarySource, Images}`（dto.go:214）；preview 端点不在 api/openapi.yaml（未迁移路由），扩展字段无 drift 门风险。
6. **现有测试**：preview_service_test.go 仅覆盖纯函数（图片提取顺序、启发式摘要），无 service 级 LLM stub。

## 已知问题

- 预览延迟 2-3s（有图缺说明的文档更长），LLM token 成本 O(每次打开)。
- 摘要文案每次漂移，读者体验不稳定。
- 前端 5min 内存缓存刷新即失，不解决根本。
