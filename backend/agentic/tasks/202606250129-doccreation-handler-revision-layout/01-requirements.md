# 需求分析：拆出 Document Revision handler 文件

## 背景

`pkg/api/doccreation/handler_documents.go` 当前同时承载 Document CRUD、Draft 兼容别名、Revision 列表 / recover / fork，以及 Export to Space 入口。Document CRUD 与 Revision 行为虽然都围绕 Document，但 Revision 是独立的历史快照与回滚 / fork 入口。当前它们混在同一 handler 文件中，降低了 Module 的 Locality。

## 目标

- 新增 `handler_revisions.go`，集中 Revision 相关 handler。
- 从 `handler_documents.go` 移出 `ListDraftRevisions`、`ListRevisions`、`RecoverDraft`、`ForkDraft`。
- 保持 route 注册、handler 方法名、请求/响应 JSON contract 和 service 调用不变。
- 不调整 Draft 历史别名语义。

## 非目标

- 不迁移 `PublishDraft` / Export to Space handler，本轮单独处理 Revision。
- 不修改 `documents_revisions.go`、`documents_revision_actions.go` 的 service Implementation。
- 不调整 Revision 生成、recover、fork 的业务语义。
- 不处理统一资产模型或 Document owner/visibility 的 P 级重构。

## 用户故事

- 作为维护者，我希望 Document CRUD handler 和 Revision handler 分开阅读，理解一个入口时不需要扫过另一类行为。
- 作为维护者，我希望 Revision 的 HTTP Interface 与 `documents_revisions.go`、`documents_revision_actions.go` 的 service Implementation 更容易对应。
- 作为测试维护者，我希望现有 route 注册和 service 测试保持不变。

## 输入输出

- 输入：`handler_documents.go` 中的 Revision handler。
- 输出：新增 `handler_revisions.go`，迁移 Revision handler。

## 影响范围

- `pkg/api/doccreation/handler_documents.go`
- `pkg/api/doccreation/handler_revisions.go`

## 约束

- 必须保持 handler 方法名不变，避免 route 注册变更。
- 必须保持状态码、错误响应和 response mapper 不变。
- 必须保留 Draft 兼容别名入口。
- 必须先验证再提交推送。

## 风险

- `RecoverDraft` 和 `ForkDraft` 使用 `uuid.Parse`，移动时必须带上 `github.com/google/uuid` import。
- `handler_documents.go` 移出 revision handler 后可能存在无用 import，需要 gofmt / 编译验证。
- 若误动 `PublishDraft`，会把 Export to Space 语义混入本轮 Revision 切片。

## 验收

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- 本切片提交并推送。
