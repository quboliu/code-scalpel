# 现状分析

## 当前实现位置

`handler.go` 当前剩余 route registration、`ListSourceDocuments`、Template handler 与共享辅助函数。Template 相关函数位于 `ListSourceDocuments` 与 `currentUserID` 之间。

## Template 相关函数

- `CreateTemplateFromDraft`
- `ListTemplates`

## 关键路径

- `RegisterRoutes` 注册 `/drafts/:id/templates` 与 `/templates`。
- handler 通过 `currentUserID`、`parseIDParam`、`writeServiceError` 处理用户、document id 与错误。
- `CreateTemplateFromDraft` 调用 Service 后组装模板、版本、DLP run 与 findings。
- `ListTemplates` 支持 `?q=` 查询，并将 Service 返回的版本记录转为 `TemplateVersionResponse`。

## 已知问题

- Template HTTP 入口仍在总 handler 文件中，和 source documents / 共享辅助函数相邻。
- 总 handler 文件已降至 223 行，本切片后将进一步接近只保留路由注册、source documents 和共享辅助函数。

## 影响上下游

- 上游路由注册保持不变。
- 下游 Service、DTO、DLP 响应转换和模板响应转换保持不变。
- 现有测试应继续通过。
