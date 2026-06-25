# 现状分析

## 当前实现位置

`pkg/api/doccreation/documents.go` 当前包含多类 Document 行为：

- `EnsureCreationDraftsCollection`
- `CreateDocument`
- `ListDocuments`
- `GetDocument`
- `UpdateDocument`
- `RestoreDraftToRevision`
- `ForkDraftFromRevision`
- `PublishDraftToSpace`
- `ListRevisions`
- `createDocumentInTx`
- `findOwnedDocument` / `findReadableDocument` / `findEditableDocumentWithDB`
- `findCurrentRevision` / `findOwnedRevisionWithDB`

`PublishDraftToSpace` 目前约 100 行，负责：

- 校验 `SpacePublisher` adapter 是否可用。
- 解析 Project ID、Revision ID、Proposal ID。
- 读取 Document、Revision、Proposal provenance。
- 计算目标 path、visibility 与 metadata。
- 调用 `spacePublisher.PublishGeneratedMarkdown` 生成 `ProjectSpaceItem` / `ProjectSpaceRevision`。

## 相关测试

Export to Space 测试已独立位于：

- `pkg/api/doccreation/service_space_export_test.go`

覆盖：

- 使用 Revision provenance 导出 markdown 到 Space。
- 未注入 publisher 时返回 `ErrSpacePublishUnavailable`。

## 领域语境

`CONTEXT.md` 已明确：

- **Export to Space** = 把独立 `Document` 归入某个 Codeset 的 Space。
- 后端旧名 `PublishDraftToSpace` 可保留。
- 该行为与 **Publish** 到 Market 不同，不应混用术语。

ADR 0010 同样记录：旧 `PublishDraftToSpace` canonical 改称 **Export to Space**，新 Publish 独占私有到 public 的语义。

## 已知问题

`documents.go` 当前同时承载 Document lifecycle、Revision 查询、Document finder helper 与 Export to Space 跨 Module 行为。Export to Space 依赖 `SpacePublisher` adapter 和 Project Space 模型，继续放在 `documents.go` 会降低 locality。

## 影响上下游

本次只移动方法到同 package 新文件。Go 编译不受文件名影响，handler 仍调用同一个 `Service.PublishDraftToSpace` 方法，测试和运行时行为不变。

## 架构判断

`documents_space_export.go` 不是新 seam。真实 seam 仍是 `SpacePublisher` Interface；新文件只是让 Export to Space implementation 与测试文件形成更清晰的 locality。
