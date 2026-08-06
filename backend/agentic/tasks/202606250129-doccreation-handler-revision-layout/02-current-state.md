# 现状分析：Revision handler 混入 Document handler

## 当前实现位置

`handler_documents.go` 当前包含：

- Document / Draft 兼容入口：`ListDrafts`、`ListDocuments`、`CreateDraft`、`CreateDocument`、`GetDraft`、`GetDocument`、`UpdateDraft`、`UpdateDocument`
- Revision 入口：`ListDraftRevisions`、`ListRevisions`、`RecoverDraft`、`ForkDraft`
- Export to Space 入口：`PublishDraft`

相关文件：

- `documents_revisions.go`：`ListRevisions` service Implementation。
- `documents_revision_actions.go`：`RestoreDraftToRevision`、`ForkDraftFromRevision` service Implementation。
- `dto_document.go`：Revision request / response DTO。
- `handler.go`：route 注册仍引用上述 handler 方法名。

## 领域约束

`CONTEXT.md` 定义 **Revision** 是 Document 的 markdown 内容在某时刻的不可变快照；Proposal 应用后产生 Revision，可从中 recover 或 fork。`CONTEXT.md` 同时明确 `Draft` 是 doc-creation API 的历史别名，canonical 实体仍是 Document。本轮只移动 handler 文件归属，不调整这些语义。

## 问题

- `handler_documents.go` 文件过宽，Document CRUD、Revision 和 Export to Space 三类行为混在一起。
- Revision service 已分布在 `documents_revisions.go` 与 `documents_revision_actions.go`，handler 仍留在 Document CRUD 文件，Locality 不足。
- 后续处理 Export to Space 时，需要先把 Revision 行为清出去，避免一个文件继续承载过多理由变化。

## 结论

本轮适合新增 `handler_revisions.go`，迁移 Revision 相关 handler。`PublishDraft` 保留给下一轮 Export to Space 切片。
