# 现状分析：core Document DTO 分布

## 当前实现位置

core Document 协议分组当前分散在三处：

- `dto_requests.go`：`CreateDocumentRequest`、`UpdateDocumentRequest`、`RecoverDraftRevisionRequest`、`ForkDraftFromRevisionRequest`
- `dto_responses.go`：`DocumentResponse`、`DocumentItemResponse`、`SourceDocumentResponse`、`ListSourceDocumentsResponse`、`DocumentRevisionResponse`、`ListRevisionsResponse`
- `dto.go`：`toDocumentResponse`、`toDocumentItemResponse`、`toRevisionResponse`

相关调用点：

- `handler_documents.go` 负责 list/create/get/update/recover/fork/revisions。
- `documents.go` 负责 create/update 业务流程。
- `source_documents.go` 返回 SourceDocument response；其 mapper 仍贴近 source document 查询实现。
- `dto_test.go` 覆盖 `toDocumentItemResponse` 字段保持和 JSON fallback。

## 领域约束

`CONTEXT.md` 已明确 `"Draft" ≡ "Document"`：后端没有独立 Draft 表，draft 是 doc-creation API 的历史别名。新文档和新命名应以 Document 为 canonical，但已有代码标识符可保留历史名。

## 问题

- core Document request、response 与 mapper 分散在三个文件里，Locality 不足。
- `dto.go` 顶部仍放置 Document mapper，使通用 mapper 文件继续偏厚。
- `dto_responses.go` 顶部混合 Document、Proposal、Plan、collaboration 等 response，协议分组不够清晰。

## 结论

本轮适合新增 `dto_document.go`，把 core Document 协议 Module 收敛到一个文件。`PublishDraftRequest` 与 PublishedSpace response 暂不移动，避免混淆 Document CRUD 和 Space export 两条语义。
