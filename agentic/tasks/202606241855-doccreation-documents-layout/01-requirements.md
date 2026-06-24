# 需求分析

## 背景

`pkg/api/doccreation/service.go` 已通过多片切分降到 1972 行，但 Document / Revision 的基础读写路径仍留在文件前半段。`Document` 和 `Revision` 是 Doc Workbench 的核心领域概念，当前它们的创建、更新、恢复、分叉、导出到 Space 和查询 helper 与 Proposal、validation、rendering helper 混在一起。

## 目标

- 把 Document / Revision 主路径集中到独立 `documents.go`。
- 保留 `CreationDraftsCollectionSlug` 导出常量名和语义不变。
- 保持 HTTP 路由、DTO、数据库 schema、错误语义和测试行为不变。
- 继续削薄 `service.go`，为后续拆 Proposal / validation / rendering 做准备。

## 非目标

- 不改变 Document 权限模型或 collaborator 逻辑。
- 不改变 Revision 生成规则、restore / fork 语义或 Export to Space 行为。
- 不改 handler、DTO、数据库模型或 migration。
- 不新增 interface 或 adapter。

## 用户故事

作为维护者，我希望 Document 和 Revision 的持久化真源逻辑集中在一个文件里，以便排查「文档内容如何变更并落为 Revision」时，不需要在巨型 `service.go` 中跨多个无关区域。

## 输入输出

输入是当前 `service.go` 中 Document / Revision 主路径和直接查询 helper；输出是新增 `pkg/api/doccreation/documents.go`，并从 `service.go` 删除对应实现。

## 影响范围

- `pkg/api/doccreation/service.go`
- 新增 `pkg/api/doccreation/documents.go`
- 本任务文档目录

## 约束

- 先完成需求、现状、设计文档，再改代码。
- 仅做同 package 机械搬迁，不改行为。
- 文档使用新加坡中文。
- 不派生子代理；当前工具规则要求用户明确要求子代理时才可派生。

## 风险

- Document helper 被 DLP、Plan、Template、Comments、Proposal apply、Project discovery 等文件复用，移动时必须保持方法名和可见性不变。
- `PublishDraftToSpace` 依赖 `SpacePublisher` 和 Proposal 查询，本片只移动方法，不改其协作方式。

## 验收标准

- `CreationDraftsCollectionSlug`、`EnsureCreationDraftsCollection`、`ensureCreationDraftsCollection` 位于 `documents.go`。
- `CreateDocument`、`ListDocuments`、`GetDocument`、`UpdateDocument` 位于 `documents.go`。
- `RestoreDraftToRevision`、`ForkDraftFromRevision`、`PublishDraftToSpace`、`ListRevisions` 位于 `documents.go`。
- `createDocumentInTx`、Document owned/readable/editable helper、current revision helper、owned revision helper 位于 `documents.go`。
- `service.go` 不再包含上述 Document / Revision 实现。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
