# 交付总结：拆出 Document Revision handler 文件

本任务已完成 `doccreation` Document Revision handler 的纯布局重构。新增 `pkg/api/doccreation/handler_revisions.go`，集中 `ListDraftRevisions`、`ListRevisions`、`RecoverDraft`、`ForkDraft`；`handler_documents.go` 收窄为 Document / Draft CRUD 与暂存的 Export to Space 入口。路由注册、handler 方法名、HTTP 状态码、错误响应、JSON response 和 service 调用保持不变。

验证已通过：`go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server`、`git diff --check`。本轮提升了 Revision handler Module 的 Locality，并为下一轮单独拆出 Export to Space handler 留出清晰切口；任务闭环。
