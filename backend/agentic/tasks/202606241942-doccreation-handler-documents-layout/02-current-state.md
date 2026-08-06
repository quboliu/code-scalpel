# 现状分析

## 当前实现位置

`handler.go` 顶部目前包含：

- `RegisterRoutes`
- `ListDrafts`
- `ListDocuments`
- `listDocuments`
- `ListSourceDocuments`
- `CreateDraft`
- `CreateDocument`
- `GetDraft`
- `GetDocument`
- `UpdateDraft`
- `UpdateDocument`
- `ListDraftRevisions`
- `RecoverDraft`
- `ForkDraft`
- `PublishDraft`
- 后续 Collaborator / Revision / Proposal / Plan 等 handler

其中 `ListSourceDocuments` 已有对应 service 文件 `source_documents.go`，但它不是 Document CRUD / Draft lifecycle 主路径，本轮不移动。

## 调用面

- `RegisterRoutes` 直接引用这些 handler 方法。
- Draft alias 方法调用 legacy Document 方法，例如 `CreateDraft -> CreateDocument`。
- `RecoverDraft` 和 `ForkDraft` 解析 revision id 后调用 service。
- `PublishDraft` 调用 Export to Space 路径并组装 response。

## 已知问题

- `handler.go` 把多个 HTTP 表面放在一个文件中，阅读者无法快速聚焦 Document lifecycle。
- Document/Draft handler 与后续 Collaborator、Plan、Preset、Comment、Paradigm、DLP handler 混在同一个 Module，locality 不好。

## 上下游影响

本轮只移动方法所在文件。路由表、HTTP contract、service 调用、DTO 转换和错误处理均不变。
