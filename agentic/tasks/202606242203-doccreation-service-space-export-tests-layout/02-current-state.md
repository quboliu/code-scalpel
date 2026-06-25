# 现状分析

## 当前实现位置

Export to Space production implementation 位于：

- `pkg/api/doccreation/documents.go`：`PublishDraftToSpace`
- `pkg/api/doccreation/handler_documents.go`：`PublishDraft`
- `pkg/api/doccreation/space_publish_adapter.go`：`SpacePublisher` 到 Space implementation 的 adapter
- `pkg/api/doccreation/service.go`：`SpacePublisher` Interface 与 `PublishGeneratedMarkdownRequest`

测试当前仍位于 `pkg/api/doccreation/service_test.go`：

- `fakeSpacePublisher`
- `TestPublishDraftToSpaceUsesRevisionProvenance`
- `TestPublishDraftToSpaceRequiresPublisher`

## 关键路径

测试覆盖以下行为：

- 使用指定 Revision 归入 Space 时，发布内容来自 Revision markdown。
- Proposal / Revision provenance 会传入 `SourceSessionID` 与 metadata。
- Space publisher 不存在时 fail-closed 返回 `ErrSpacePublishUnavailable`。

## 已知问题

`service_test.go` 同时承载 Proposal、generation、trace、diagram asset、helper 等测试。Export to Space 的 fake adapter 和测试散在综合文件中，维护归入 Space 行为时 locality 不足。

## 影响上下游

本次只移动测试与专用 fake adapter。同 package 下仍可复用 `newDocCreationTestDB`、`seedDocCreationProposalFixture` 和 `stringPtr`。Go test 发现机制不受文件名变更影响。

## 架构判断

`service_space_export_test.go` 不是新 seam。真实 seam 仍是 `SpacePublisher` Interface，`fakeSpacePublisher` 只是测试 adapter。把 fake adapter 与测试放在一起，可以提升 Export to Space 测试 slice 的 locality。
