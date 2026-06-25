# 需求分析：拆出 Web / Discovery handler 文件

## 背景

DTO 层已完成按协议 Module 拆分。当前 `pkg/api/doccreation/handler_plans.go` 仍同时承载 Plan 主闭环 handler，以及 Web search、Project discovery、Web snapshot 这三类外部取证入口。后者的 service 和 DTO 已分别位于 `web_search.go`、`project_discovery.go`、`dto_web.go`，但 handler 仍混在 Plan 文件中，降低 Locality。

## 目标

- 新增 `handler_web.go`，集中 Web search、Project discovery、Web snapshot handler。
- 从 `handler_plans.go` 移除外部取证 handler，使其只保留 Plan 主闭环入口。
- 保持路由注册、handler 方法名、请求/响应 JSON contract 和 service 调用不变。
- 不改变 Web search、Project discovery、Web snapshot 业务语义。

## 非目标

- 不调整 `/doc-creation/plans/:id/web-search`、`/discover-projects`、`/web-snapshots/:id` 路由。
- 不修改 `web_search.go`、`project_discovery.go` 的 service Implementation。
- 不调整 Composer Context Resolution 或 Plan JSON schema。
- 不处理统一资产模型相关 P 级重构。

## 用户故事

- 作为维护者，我希望阅读 Plan handler 时只看到 Plan 主闭环，外部取证入口集中在 Web / Discovery handler Module。
- 作为维护者，我希望 Web search 的 handler、DTO、service 文件命名对齐，后续修改 web 取证时有更好的 Locality。
- 作为测试维护者，我希望现有 service 测试和 route 调用点保持不变。

## 输入输出

- 输入：`handler_plans.go` 中的 `RunPlanWebSearch`、`DiscoverPlanProjects`、`GetWebSnapshot`。
- 输出：新增 `handler_web.go`，迁移上述三个 handler。

## 影响范围

- `pkg/api/doccreation/handler_plans.go`
- `pkg/api/doccreation/handler_web.go`

## 约束

- 必须保持 handler 方法名不变，避免 route 注册变更。
- 必须保持状态码、错误响应和响应结构不变。
- 必须先验证再提交推送。

## 风险

- 移动 handler 时如果漏掉 `net/http` 或 `gin` import，会造成编译失败。
- 若误改 route 注册，会影响前端和 API 客户端。
- `DiscoverPlanProjects` 返回 Plan response 和候选 response，迁移时必须保持 mapper 调用不变。

## 验收

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- 本切片提交并推送。
