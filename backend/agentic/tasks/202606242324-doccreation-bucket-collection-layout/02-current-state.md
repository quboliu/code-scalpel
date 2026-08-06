# 现状分析

## 当前实现位置

`documents.go` 当前包含：

- `CreationDraftsCollectionSlug`
- `EnsureCreationDraftsCollection`
- `ensureCreationDraftsCollection`
- `CreateDocument`
- `ListDocuments`
- `GetDocument`
- `UpdateDocument`
- `createDocumentInTx`

## 调用链

`ensureCreationDraftsCollection` 被以下路径调用：

- `CreateDocument`：新建 Workbench Document 前确保 collection 存在。
- `ListDocuments`：列表查询先定位当前用户的 reserved collection。
- `createDocumentInTx`：Plan generation 创建新 Document 时复用。
- `ForkDraftFromRevision`：从历史 Revision fork 新 Document 时复用。

`CreationDraftsCollectionSlug` 还被测试 fixture 和 `doccollection.DeleteCollection` 的 protected collection 规则引用。

## 领域语境

`CONTEXT.md` 已明确 Bucket 是用户级存储桶，用于暂存 Workbench 正在创作、尚未归位的独立 Document / DiagramSet。`Flagged ambiguities` 同时说明 “Draft” 是 doc-creation API 历史别名，不是独立实体。

因此本次新文件采用 Bucket 命名；旧 `CreationDraftsCollectionSlug` 与函数名保留，只作为历史兼容 Interface。

## 已知问题

Bucket collection implementation 与 Document CRUD 混在同一个文件。这个 implementation 不构成新的外部 seam，但它有稳定职责：根据 userID 获取或创建 reserved collection。

## 影响上下游

Go 同 package 文件移动不会改变调用方式。只要导出常量和方法签名保持不变，测试与历史调用无需调整。

## 架构判断

本切片是 locality 优化，不是统一资产模型落地。按“一个 adapter = hypothetical seam”原则，不新增 repository 或 Bucket Interface。
