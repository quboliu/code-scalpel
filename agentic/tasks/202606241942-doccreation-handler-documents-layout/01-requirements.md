# 需求分析

## 背景

`pkg/api/doccreation/handler.go` 当前 1240 行，是 doccreation 目录内除测试和 DTO 外最大的运行时代码文件。它同时承载路由注册、Document/Draft handler、Plan handler、Preset handler、Comment handler、Web Search、Trace、Paradigm、DLP、Proposal 等多个 HTTP 表面。

`service.go` 已经完成收敛后，下一步需要降低 handler 文件的阅读成本。Document/Draft/Revisions handler 在文件顶部连续分布，适合低风险拆分。

## 目标

- 新增 `pkg/api/doccreation/handler_documents.go`，集中承载 Document / Draft / Revision HTTP handler。
- 保持 `handler.go` 中的 `RegisterRoutes` 不变，避免路由行为变化。
- 让 `handler.go` 逐步回到路由注册和公共 helper 的入口角色。

## 非目标

- 不改任何路由路径、HTTP status、响应结构或错误文案。
- 不改 service 层逻辑。
- 不改 DTO 转换。
- 不处理 Dependabot 漏洞告警。

## 用户故事

作为维护者，我希望 Document / Draft / Revision HTTP handler 能集中在一个文件中，这样排查 `/doc-creation/drafts` 与 legacy `/documents` alias 时，不需要在包含 Plan、Paradigm、DLP、Trace 的巨大 handler 文件中滚动。

## 输入输出

- 输入：`handler.go` 中 Document / Draft / Revision 相关 handler。
- 输出：新增 `handler_documents.go`，`handler.go` 删除对应方法。

## 影响范围

- `pkg/api/doccreation/handler.go`
- 新增 `pkg/api/doccreation/handler_documents.go`
- 本任务文档目录

## 约束

- 只做同 package 机械搬迁。
- 不改 `RegisterRoutes`。
- 不移动 `currentUserID`、`parseIDParam`、`writeServiceError` 等公共 helper。

## 风险

- 新文件需要正确 import `net/http`、`gin` 和 `uuid`。
- Document handler 使用 legacy alias 方法互调，搬迁后仍需同 package 可见。
- 响应 status 和错误文案是 HTTP contract，不能变化。

## 验收

- `ListDrafts`、`ListDocuments`、`listDocuments`、`CreateDraft`、`CreateDocument`、`GetDraft`、`GetDocument`、`UpdateDraft`、`UpdateDocument`、`ListDraftRevisions`、`RecoverDraft`、`ForkDraft`、`PublishDraft`、`ListRevisions` 位于 `handler_documents.go`。
- `handler.go` 不再承载上述方法。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
