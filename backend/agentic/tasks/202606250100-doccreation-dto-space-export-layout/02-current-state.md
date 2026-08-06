# 现状分析：Export to Space DTO 分布

## 当前实现位置

Export to Space 协议分组当前分散在三处：

- `dto_requests.go`：`PublishDraftRequest`
- `dto_responses.go`：`PublishDraftResponse`、`PublishedSpaceItemResponse`、`PublishedSpaceRevisionResponse`
- `dto.go`：`toPublishedSpaceItemResponse`、`toPublishedSpaceRevisionResponse`

相关调用点：

- `handler_documents.go` 绑定 `PublishDraftRequest`，调用 `PublishDraftToSpace`，并组装 `PublishDraftResponse`。
- `documents_space_export.go` 实现历史命名的 `PublishDraftToSpace`。
- `service_space_export_test.go` 覆盖服务路径。
- `dto_test.go` 覆盖 PublishedSpace item / revision mapper 字段和 JSON fallback。

## 领域约束

`CONTEXT.md` 已明确：旧 `PublishDraftToSpace` 是 Document 到 Codeset Space 的归入动作，canonical 应称为 **Export to Space**，不要与私有到公共的 **Publish** 混淆。历史代码标识符可保留。

## 问题

- Export to Space request、response 与 mapper 分散，维护时 Locality 不足。
- 通用 `dto.go` 顶部仍放置 Space mapper，使该文件继续承担不相关协议细节。
- 通用 `dto_responses.go` 中 PublishedSpace response 与 Proposal / Plan response 混在一起，协议分组不清。

## 结论

本轮适合新增 `dto_space_export.go`，把 Export to Space 协议 Module 收敛到一个文件。该切片不改变历史函数名和业务语义。
