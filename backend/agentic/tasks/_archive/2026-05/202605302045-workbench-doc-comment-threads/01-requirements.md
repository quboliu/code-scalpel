# 01 需求分析

## 目标

- 为 Workbench Doc draft 增加评论线程。
- 支持创建 thread、回复、resolve。
- 复用 `DocumentCollaborator` 的 viewer/commenter/editor/owner 权限语义。
- anchor 以 JSON 保存，支持文档级、行级、选区级扩展。

## 验收标准

- 新增 `document_comment_threads` / `document_comments`。
- `GET/POST /doc-creation/drafts/:id/comments` 可列表/创建 thread。
- `POST /doc-creation/comments/:id/replies` 可回复。
- `POST /doc-creation/comments/:id/resolve` 可关闭 thread。
- commenter 可创建/回复，viewer 不可创建。
