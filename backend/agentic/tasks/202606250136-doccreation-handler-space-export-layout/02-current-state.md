# 现状分析

## 当前实现位置

- `pkg/api/doccreation/handler.go` 注册 `POST /doc-creation/drafts/:id/publish` 到 `h.PublishDraft`。
- `pkg/api/doccreation/handler_documents.go` 当前同时承载 Document / Draft CRUD handler 与 `PublishDraft`。
- `pkg/api/doccreation/dto_space_export.go` 已承载 `PublishDraftRequest`、`PublishDraftResponse` 与 Published Space response mapper。
- `pkg/api/doccreation/documents_space_export.go` 已承载 `Service.PublishDraftToSpace`。
- `pkg/api/doccreation/service_space_export_test.go` 已覆盖 Export to Space 的 service 行为。

## 关键路径

1. HTTP route `POST /doc-creation/drafts/:id/publish` 进入 `Handler.PublishDraft`。
2. Handler 解析当前用户、Document ID 和 `PublishDraftRequest`。
3. Handler 调用 `Service.PublishDraftToSpace`。
4. Service 通过 `SpacePublisher` Adapter 写入 Codeset Space。
5. Handler 返回 `PublishDraftResponse`，包含 Document、Revision、SpaceItem、SpaceRevision。

## 领域约定

`CONTEXT.md` 与 ADR 0010 已明确：

- 历史代码标识符 `PublishDraftToSpace` 可保留。
- canonical 语义是 **Export to Space**，即 Document 归入 Codeset Space。
- 该动作不是新的 **Publish**，不代表私有资产发布到 Market。

## 当前问题

从 Module locality 看，`handler_documents.go` 的 Interface 看似是 Document / Draft CRUD，但 Implementation 里混入了 Export to Space 跨 Module 行为。删除测试可以看出，`handler_documents.go` 并不是 Export to Space 行为的合适聚合点：DTO、service 与测试都已经移到 `space_export` 命名文件，只有 handler 还残留在 CRUD 文件中。

## 上下游影响

- 上游 route registration 不需要变化。
- 下游 service method、DTO mapper、Adapter seam 不需要变化。
- 测试 surface 不扩大，仍通过现有包测试和构建验证迁移是否等价。
