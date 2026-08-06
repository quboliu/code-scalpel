# 现状分析

## 当前实现位置

`documents.go` 当前包含：

- `EnsureCreationDraftsCollection`
- `ensureCreationDraftsCollection`
- `CreateDocument`
- `ListDocuments`
- `GetDocument`
- `UpdateDocument`
- `RestoreDraftToRevision`
- `ForkDraftFromRevision`
- `createDocumentInTx`

已有拆分文件：

- `documents_finders.go`：Document 读取 / 编辑权限 finder。
- `documents_revisions.go`：Revision 列表与 current revision finder。
- `documents_space_export.go`：Draft 发布到 Space。

## 调用链

`handler_documents.go` 中：

- `RecoverDraft` 调用 `Service.RestoreDraftToRevision`。
- `ForkDraft` 调用 `Service.ForkDraftFromRevision`。

这两个 Service 方法都通过 `findOwnedRevisionWithDB` 确认 Revision 与 Document 关系，并在事务内写 Document 与 DocumentRevision。

## 领域语境

`CONTEXT.md` 中，Revision 是 Document markdown 内容在某时刻的不可变快照；Proposal 应用后产生新 Revision，可从中 recover 或 fork。ADR 0008 也明确 markdown 是 Document 内容真源，Revision 保留编辑历史与 Proposal 溯源。

ADR 0013 / 0019 讨论过更大的资产 owner / visibility / fork/reference 模型，但本次只移动 Workbench Draft 的历史 Revision 操作，不触碰跨资产模型。

## 已知问题

`documents.go` 的 Document CRUD 和 Revision action 混在一起。`RestoreDraftToRevision` / `ForkDraftFromRevision` 不是新的外部 seam，但它们有清楚的内部 Module 边界：输入是 Document ID + Revision ID，输出是新 Document 状态 / 新 Revision。

## 影响上下游

Go 同 package 文件移动不会改变 handler、测试和其他 Service 方法调用方式。只要 import 正确，现有 Interface 不变。

## 架构判断

本切片是 locality 优化，不是深层 Interface 重构。按“一个 adapter = hypothetical seam”原则，不为这两个方法新增 repository 或 revision action Interface。
