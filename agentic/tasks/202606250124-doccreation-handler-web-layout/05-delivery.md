# 交付总结：拆出 Web / Discovery handler 文件

本任务已完成 `doccreation` Web / Discovery handler 的纯布局重构。新增 `pkg/api/doccreation/handler_web.go`，集中 `RunPlanWebSearch`、`DiscoverPlanProjects`、`GetWebSnapshot`；`handler_plans.go` 收窄为 Plan 主闭环 handler。路由注册、handler 方法名、HTTP 状态码、错误响应、JSON response 和 service 调用保持不变。

验证已通过：`go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server`、`git diff --check`。本轮提升了 Web / Discovery handler Module 的 Locality，并让 handler 文件布局与已拆出的 `dto_web.go`、`web_search.go`、`project_discovery.go` 对齐；任务闭环。
