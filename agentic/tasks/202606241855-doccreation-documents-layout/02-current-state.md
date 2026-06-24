# 现状分析

## 当前实现位置

Document / Revision 相关逻辑当前位于 `pkg/api/doccreation/service.go`：

- `CreationDraftsCollectionSlug`
- `EnsureCreationDraftsCollection`
- `ensureCreationDraftsCollection`
- `CreateDocument`
- `ListDocuments`
- `GetDocument`
- `UpdateDocument`
- `RestoreDraftToRevision`
- `ForkDraftFromRevision`
- `PublishDraftToSpace`
- `ListRevisions`
- `createDocumentInTx`
- `findOwnedDocument`
- `findOwnedDocumentWithDB`
- `findReadableDocument`
- `findReadableDocumentWithDB`
- `findEditableDocumentWithDB`
- `findCurrentRevision`
- `findCurrentRevisionWithDB`
- `findOwnedRevisionWithDB`

## 关键路径

HTTP 入口位于 `pkg/api/doccreation/handler.go`：

- `GET /documents` → `ListDocuments`
- `POST /documents` → `CreateDocument`
- `GET /documents/:id` → `GetDocument`
- `PATCH /documents/:id` → `UpdateDocument`
- `GET /documents/:id/revisions` → `ListRevisions`
- Revision restore / fork / export routes 调用对应 `Service` 方法。

复用路径：

- `plans.go` 在创建 Proposal 时调用 `createDocumentInTx` 和 Document 查询 helper。
- `dlp.go` 读取 Document / Revision markdown。
- `templates.go` 读取 Document / Revision 创建模板。
- `proposal_apply.go` 应用 Proposal 时读取 Document。
- `comments.go` 和 `project_discovery.go` 使用 readable / owned helper。

## 已知问题

- `service.go` 仍是包内最大文件，Document 主路径占据前半段，后半段还有 Proposal / validation / rendering helper。
- `Document` 和 `Revision` 在 `CONTEXT.md` 中是一等领域概念，但实现 locality 仍不足。
- `CreationDraftsCollectionSlug` 与 ensure 草稿集合逻辑属于 Document 草稿存储语义，留在 `service.go` 顶部会让根文件继续承载过多领域细节。

## 上下游影响

本片只移动同 package 代码，不改变方法名、参数、返回值或可见性。调用方继续使用同一 `Service` 方法和 helper。

## 领域与 ADR 依据

- `CONTEXT.md` 定义 `Document` 为文档创作持久实体，以 markdown 为内容真源。
- `CONTEXT.md` 定义 `Revision` 为 Document markdown 内容在某时刻的不可变快照。
- ADR 0008 明确 markdown 始终是内容真源，Proposal 应用后落为新 Revision；本片只提升文件布局 locality，不改变该契约。
