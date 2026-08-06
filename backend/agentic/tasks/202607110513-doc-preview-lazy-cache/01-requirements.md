# 01 需求分析 — doc-collections 文章预览懒解析缓存

## 背景

doc-collections 列表页右侧预览栏（DocPreviewRail）每次展开都调 `GET /documents/:id/preview`，后端每请求现算：LLM 摘要（30s 超时）+ 图片说明 LLM 补全（45s 超时），算完即扔。用户报告「每次都从头来」，经症状级取证属实：同一文档连打三次耗时 2.2s / 2.9s / 2.9s，`summary_source=llm`，且两次返回的摘要文案不同（LLM 随机性导致预览文案漂移）。

## 目标

1. 预览产物（摘要 + 图片列表及说明）第一次算出后持久化（懒解析 / lazy materialization），后续请求毫秒级返回。
2. 文档内容变更后缓存自动失效并在下次请求时重算。
3. 摘要文案稳定：同一内容版本的预览逐字节一致。

## 非目标

- 不做后台预热 / 发布钩子预热（可作后续迭代）。
- 不做并发去重（singleflight）：列表预览为单用户单文档触发，双跑概率低，留观察。
- 不改前端（响应契约向后兼容扩展）。

## 用户故事

- 作为读者，我第二次展开同一篇文章的预览时，摘要与图片说明应立即出现，且文案与上次一致。
- 作为作者，我编辑文章正文或标题后，预览摘要应反映新内容（下次打开时重算）。
- 作为作者，我在 attachments 里手工放置的 `ai_summary` 永远优先于机器摘要。

## 输入输出

- 输入：`GET /documents/:id/preview`（不变）。
- 输出：`DocumentPreviewResponse{summary, summary_source, images, cached}`——新增 `cached bool` 字段（向后兼容）。

## 影响范围

- 后端 `pkg/api/doccollection/`：preview_service.go（读缓存/写回）、dto.go（+cached）。
- 存储：复用 `documents.attachments` jsonb 字段 + 现成 `PatchDocumentAttachments`（key 级原子合并），**零数据库迁移**。
- 前端零改动。

## 约束与风险

- 公开访客经 `findPublishedDocumentForPublic` 拿到的是 published snapshot 的 markdown，owner 拿 live——两个内容版本并存，缓存必须按内容 hash 分桶（容量 2 的 LRU），否则互相覆盖打架。
- LLM 不可用时的启发式摘要不得写入缓存（否则 LLM 恢复后无法自动升级）。
- attachments jsonb 并发写：必须走 `PatchDocumentAttachments`（jsonb `||` 原子合并，ADR 0010），不得 read-modify-write。

## 验收标准

1. 同一文档第 1 次 preview 为 LLM 级耗时，第 2、3 次 < 100ms 且 summary 逐字节一致，`cached=true`。
2. PATCH 文档 markdown 后再 preview：重算（耗时回到 LLM 级），新摘要反映新内容。
3. LLM 摘要成功后手工在 attachments 放 `ai_summary`：预览 summary 立即变为手工值（不需等缓存失效）。
4. 单测覆盖：命中 / miss / hash 失效 / 手工摘要优先 / heuristic 不缓存 / LRU 容量 2。
5. `make gate` 全绿。
