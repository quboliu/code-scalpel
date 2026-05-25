# 现状分析

## 文档信息

- Task ID: 202605201028-doc-collections-hf-redesign
- 日期: 2026-05-20

## 一、数据现状

`documents` 表当前 20 行，实为 10 个主题 × 2 条：

| 后缀 | 字数 | 含义 |
| --- | --- | --- |
| `xxx (框架)` | markdown ≈ 300 字 | 带占位符的章节骨架模板（📋） |
| `xxx (示例)` | markdown ≈ 3000~5600 字 | 填充后的完整示例文章（📖） |

- `Document` 模型**已有** `Framework string`（text）字段，当前 10/10 全空。
- `Document` 模型有 `Attachments`（jsonb）存放 structure/format/reasoning 抽取结果；
  当前仅 `BERT...(框架)` 一条有 `attachments.structure`。
- `Document` 模型有 `ParentID`（uuid，可空），当前样例数据未使用。

结论：模型本就是「一篇文档 = 正文(markdown) + 骨架(framework) + 抽取(attachments)」，
种子脚本误把正文与骨架拆成两篇。

## 二、种子来源

`internal/bootstrap/migrate_markdown_templates.go`：

- 读 `templates/markdown/*.md`（框架）与 `templates/markdown_examples/*.md`（示例）。
- 每对调用 `upsertMarkdownDoc` **两次**，分别建 `meta.Name+" (框架)"` 与
  `meta.Name+" (示例)"` 两篇文档。
- 幂等键：`(collection_id, title)`。
- 由 `cmd/server/main.go` 在 demo user 就绪后调用。

## 三、后端接口现状

- `GET /api/v1/document-collections/:id/documents`（`ListDocuments`）：
  `service.ListDocuments` 直接 `Find(&docs)` 返回完整 `models.Document`，
  `ToDocumentResponse` 输出含 `markdown` / `framework` / `attachments`。
  **列表接口已返回全文**，卡片做全文预览无需改接口。
- `GET /documents/:id`、`PUT /documents/:id`、`POST /documents/:id/extract`
  均已支持 `framework` / `attachments` 字段。

结论：本次**无需任何后端接口改动**。

## 四、前端现状

- `doc-collections/page.tsx`（221 行）：单列行式列表，顶部标签筛选条。
- `doc-collections/[documentId]/page.tsx`（252 行）：Monaco 源码编辑器
  （源码 / 分屏 / 预览三模式）+ `TagInput` + `AttachmentsDrawer`。
- `components/doc-collection/AttachmentsDrawer.tsx`（344 行）：**右侧滑出抽屉**，
  含 4 个 tab —— 框架 / 结构提取 / 格式规则 / 推理流；每个抽取 tab 有「运行 agent」
  按钮。这其实已是「框架 + 扩展模块」的雏形，只是藏在滑出抽屉里。
- 其它组件：`MarkdownSourceEditor.tsx`（Monaco）、`TagInput.tsx`、`PlateEditor.tsx`。

## 五、与本次需求的关系

- 「框架/示例合并」：把 `框架` 文档的 `markdown` 写入 `示例` 文档的 `framework`
  字段，删除 `框架` 文档，去掉 `示例` 后缀 —— 纯数据迁移，无结构变更。
- 「HF 风格浏览页」：列表接口已返回 `markdown`，可直接渲染全文预览卡片。
- 「HF 风格详情页右栏」：把 `AttachmentsDrawer` 的 4 个 tab 从滑出抽屉
  提升为详情页常驻右栏的堆叠模块卡片。

## 六、可能受影响的上下游

- `cmd/server/main.go` 启动序列：需新增合并迁移调用。
- 用户自建空白文档：新布局对其同样适用（framework / attachments 为空即可）。
- 无其它模块引用 doc-collections 页面组件。
