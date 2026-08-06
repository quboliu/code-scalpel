# 现状分析

## 当前实现位置

`handler.go` 当前仍包含路由注册、source documents、Collaborator、template-from-draft、Paradigm、Template 与共享辅助函数。Collaborator 相关函数位于 `ListSourceDocuments` 与 `CreateTemplateFromDraft` 之间。

## Collaborator 相关函数

- `ListCollaborators`
- `AddCollaborator`
- `RemoveCollaborator`

## 关键路径

- `RegisterRoutes` 注册草稿协作者列表、添加与删除路由。
- handler 通过 `currentUserID`、`parseIDParam`、`writeServiceError` 处理用户、document id 与错误。
- `RemoveCollaborator` 额外解析 `:userId` 为 `uuid.UUID`。
- Service 返回 collaborator model，再通过 `toCollaboratorResponse` 转响应。

## 已知问题

- 协作者 HTTP 入口仍在总 handler 文件中，和 source documents / template-from-draft 概念相邻，局部性不足。
- 总 handler 文件仍有 498 行，需要继续收敛。

## 影响上下游

- 上游路由注册保持不变。
- 下游 Service、DTO 和响应转换函数保持不变。
- 现有测试应继续通过。
