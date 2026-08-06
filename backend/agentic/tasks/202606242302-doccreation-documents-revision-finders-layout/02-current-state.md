# 现状分析

## 当前实现位置

`documents.go` 当前末尾包含：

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

其中 `createDocumentInTx` 是 Document 创建主路径的一部分，仍贴近 `CreateDocument`；其余 helper 是查询支撑行为。

## 调用链

Revision helper 被以下路径使用：

- `GetDocument` / `UpdateDocument` / `RestoreDraftToRevision` / `ForkDraftFromRevision`
- `plans.go` 中生成 Proposal 时读取当前 Revision
- `templates.go` 中从 Document 创建模板时读取 Revision
- `documents_space_export.go` 中 Export to Space 时读取 Revision

Document finder helper 被以下路径使用：

- `documents.go` lifecycle 方法
- `plans.go` / `proposals.go` / `proposal_apply.go`
- `comments.go` / `collaborators.go` / `dlp.go`
- `templates.go` / `distill.go` / `project_discovery.go`

## 领域语境

`CONTEXT.md` 明确：

- **Document** 是文档创作的持久实体，以 markdown 为内容真源。
- **Revision** 是 Document markdown 内容在某时刻的不可变快照。
- Proposal 应用后产生新 Revision；手敲编辑不自动等同于 Revision。

因此 Revision 查询和 Document 可读 / 可写查询是 Document lifecycle 的支撑行为，但不是单个 lifecycle 方法自身。

## 已知问题

`documents.go` 仍然把 lifecycle command 和 repository-style finder helper 混在一个文件里。虽然这些 helper 不是独立 seam，但它们具备稳定、复用频繁的内部 Interface，单独放置能提升 locality。

## 影响上下游

本次只移动同 package 方法。Go 编译不受文件名影响，所有调用点仍调用同名方法，handler 和 DTO 不变。

## 架构判断

`documents_revisions.go` 与 `documents_finders.go` 都不是新 seam。真实 seam 仍是 Service 内部 helper Interface；本切片只把支撑查询行为从 lifecycle implementation 中分离，提高后续维护 leverage。
