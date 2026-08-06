# 现状分析

## 当前实现位置

Document collaborator 相关逻辑当前位于 `pkg/api/doccreation/service.go`：

- `ListCollaborators`
- `AddCollaborator`
- `RemoveCollaborator`
- `normalizeCollaboratorRole`

HTTP 入口位于 `pkg/api/doccreation/handler.go`，DTO 响应转换位于 `pkg/api/doccreation/dto.go`。

## 关键路径

路由调用链：

- `GET /drafts/:id/collaborators` → `ListCollaborators`
- `POST /drafts/:id/collaborators` → `AddCollaborator`
- `DELETE /drafts/:id/collaborators/:userId` → `RemoveCollaborator`

权限语义：

- 列表需要 `findReadableDocument`。
- 添加和删除需要 owner 通过 `findOwnedDocument`。
- 添加会校验目标 user 存在，并用 `FirstOrCreate` upsert role。

## 已知问题

- collaborator 方法在 `service.go` 中夹在 proposal 与 validation 区域之间，locality 不完整。
- role 归一化 helper 位于通用 normalization 区域，但只被 collaborator 添加路径使用。
- comment thread 的 ACL helper 在 `comments.go`，与 collaborator 管理方法分离但语义相邻；本片先不合并，避免跨文件行为重组。

## 上下游影响

本片只移动同 package 代码，不改变方法名、参数、返回值或可见性。handler、DTO、tests 和 comments ACL helper 应保持不变。

## 领域与 ADR 依据

- `CONTEXT.md` 定义 `Document` 为文档创作持久实体；collaborator 是 Document 读写权限的支撑机制。
- ADR 0008 指出协作/评论等不是主闭环，应从主工作台渐进呈现。本片后端文件布局与该方向一致，但不改变 UI 或产品行为。
