# 方案设计

## 候选方案

### 方案 A：只移动公开 Document 方法

只移动 `CreateDocument`、`ListDocuments`、`GetDocument`、`UpdateDocument`、`ListRevisions` 等公开方法，查询 helper 留在 `service.go`。

优点是移动范围较小；缺点是删除测试不理想：Document 权限查询和 Revision 真源读取仍散在 `service.go`，locality 不完整。

### 方案 B：移动 Document / Revision 主路径和直接 helper

把草稿集合常量与 ensure 逻辑、Document CRUD、Revision restore/fork/list、Export to Space、`createDocumentInTx` 和 Document/Revision 查询 helper 一起移到 `documents.go`。

优点是 Document / Revision module 的接口和实现集中，后续其他文件复用 helper 时也更容易定位。缺点是 `documents.go` 会包含 Export to Space，这条路径依赖 Proposal 和 SpacePublisher。

### 方案 C：同时移动 collaborator 方法

在方案 B 基础上把 `ListCollaborators`、`AddCollaborator`、`RemoveCollaborator` 也移入 `documents.go`。

优点是文件更少；缺点是 collaborator 是独立 ACL 语义，本轮同时移动会扩大范围。保留它作为下一片更清晰。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `pkg/api/doccreation/documents.go`。
2. 从 `service.go` 机械搬迁：
   - `CreationDraftsCollectionSlug`
   - `EnsureCreationDraftsCollection`
   - `ensureCreationDraftsCollection`
   - `CreateDocument`
   - `ListDocuments`
   - `GetDocument`
   - `UpdateDocument`
   - `RestoreDraftToRevision`
   - `ForkDraftFromRevision`
   - `PublishDraftToSpace`
   - `ListRevisions`
   - `createDocumentInTx`
   - Document / Revision 查询 helper
3. 暂不移动 collaborator 和 `ListProposals`。
4. `gofmt` 后运行聚焦测试、相关包测试、server 构建和 diff 检查。

## 接口与数据结构

无变更。没有新增路由、DTO、模型字段或 migration。

## 兼容性

同 package 搬迁不影响调用方；`CreationDraftsCollectionSlug` 保持导出名称，兼容既有测试和历史调用。

## 回滚方案

如验证失败，删除 `documents.go` 并把搬迁内容恢复到 `service.go` 原位置即可。由于无 schema 和接口变更，不涉及数据回滚。

## 验证方案

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/documents.go`
- `rg` 确认 Document / Revision 方法落在 `documents.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
