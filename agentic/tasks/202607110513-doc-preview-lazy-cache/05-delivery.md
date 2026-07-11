# 05 交付总结 — doc-collections 文章预览懒解析缓存

## 变更说明

- `pkg/api/doccollection/preview_cache.go`（新增）：缓存纯逻辑层——内容指纹（title+markdown SHA-256）、`attachments.preview_cache.entries` 容量 2 LRU 的解析/命中/upsert patch、写回条件（heuristic 降级产物与 enrich 失败不落盘）、256KB 大小护栏、`persistPreviewCache`（走 `PatchDocumentAttachments` jsonb key 级原子合并，写失败仅告警）。
- `pkg/api/doccollection/preview_service.go`：`GetDocumentPreview` 接读写路径（命中即回、手工 `ai_summary` 覆盖缓存值保持最高优先、miss 现算+条件写回）；`enrichDocumentPreviewImages` 改为返回终态 bool。
- `pkg/api/doccollection/dto.go`：`DocumentPreviewResponse` 新增 `cached bool`（向后兼容）。
- `pkg/api/doccollection/preview_cache_test.go`（新增）：7 个单测钉住缓存语义。

## 设计要点（为什么这样做）

- **零迁移**：复用 `documents.attachments` jsonb 与现成的原子 Patch 写入器（ADR 0010 并发约束），任务保持 A 级。
- **懒失效**：缓存自带 content_hash，请求时对比——不侵入任何写 markdown 的路径，天然覆盖 doc-creation apply / studio 保存 / PATCH / publish 全部来源。
- **LRU-2 分桶**：owner 看 live、公开访客看 published snapshot（`applyPublishedSnapshotsForPublic` 只替换 Markdown/Content，Attachments 恒为 live 行），两个内容版本各占一条互不打架。
- **降级不污染**：LLM 不可用时的 heuristic 摘要不落缓存，LLM 恢复后自动升级。

## 闭环验收

04 文档五项症状级验证全过：约 2000 倍加速、摘要逐字节稳定、编辑即失效、手工摘要最高优先、浏览器实际路径 `cached:true`。`make gate` 绿。

## 遗留与后续（非阻塞）

- 并发 miss 双跑 LLM（无 singleflight）：概率低，留观察，后写胜语义无害。
- 可选迭代：发布钩子预热 snapshot 版本缓存；preview 端点迁入 openapi.yaml。
