# 现状分析

## 当前实现位置

`handler.go` 当前承载路由注册、`ListSourceDocuments`、`currentUserID`、`parseIDParam` 和 `writeServiceError`。`ListSourceDocuments` 位于 `RegisterRoutes` 之后、共享辅助函数之前。

## Source 相关函数

- `ListSourceDocuments`

## 关键路径

- `RegisterRoutes` 注册 `/source-documents`。
- handler 通过 `currentUserID` 取当前用户。
- Service 层已有 `ListSourceDocuments`，实现位于 `source_documents.go`。
- 响应结构为 `ListSourceDocumentsResponse`。

## 已知问题

- `ListSourceDocuments` 是 `handler.go` 中最后一个领域 handler，留下它会让总文件仍混有业务入口。
- 总 handler 文件当前 173 行，本切片后会更像纯路由/辅助文件。

## 影响上下游

- 上游路由注册保持不变。
- 下游 Service、DTO 和响应转换保持不变。
- 现有测试应继续通过。
