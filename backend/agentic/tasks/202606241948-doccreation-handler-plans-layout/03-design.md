# 方案设计

## 候选方案

### 方案一：只拆 Plan 生命周期 handler

只迁移 `CreatePlan`、`GetPlan`、`UpdatePlan`、`ConfirmPlan`、`GeneratePlan`。

优点：范围最小。

缺点：`RunPlanWebSearch` 与 `DiscoverPlanProjects` 仍留在总 handler 文件中，Plan 相关阅读路径仍被拆散。

### 方案二：拆出 Plan handler 文件，包含 Plan-adjacent web 功能

迁移 Plan 生命周期 handler，并把 `RunPlanWebSearch`、`DiscoverPlanProjects`、`GetWebSnapshot` 一并放入 `handler_plans.go`。

优点：Plan 创建、确认、生成、联网取证与 snapshot 查看集中，局部性更好。

缺点：`GetWebSnapshot` 的路由不是 `/plans/:id` 下的子路由，需要通过文件注释和函数注释保留语义。

## 最终方案

采用方案二。新增 `pkg/api/doccreation/handler_plans.go`，同包内承载 Plan 生命周期与 Plan 联网取证相关 handler。`RegisterRoutes` 留在 `handler.go`，路由声明不变。

## 实施切片

1. 创建本任务文档。
2. 新增 `handler_plans.go`，迁移目标函数。
3. 从 `handler.go` 删除被迁移函数。
4. `gofmt` 格式化。
5. 执行测试、构建、diff 检查。
6. 补齐验证与交付文档，提交并推送。

## 变更点

- 新增 `pkg/api/doccreation/handler_plans.go`
- 更新 `pkg/api/doccreation/handler.go`

## 接口与数据结构变更

无。HTTP 路由、请求 DTO、响应 DTO、Service 调用均不变。

## 兼容性

函数仍属于 `doccreation` 包，方法接收者仍是 `*Handler`，因此路由注册和测试调用无需修改。

## 回滚方案

如验证失败，可将 `handler_plans.go` 中函数搬回 `handler.go`，删除新文件，并重新 `gofmt`。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
