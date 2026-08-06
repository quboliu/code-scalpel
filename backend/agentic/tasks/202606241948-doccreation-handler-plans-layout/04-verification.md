# 验证记录

## 静态检查

- `rg` 确认 `CreatePlan`、`GetPlan`、`UpdatePlan`、`ConfirmPlan`、`GeneratePlan`、`RunPlanWebSearch`、`DiscoverPlanProjects`、`GetWebSnapshot` 只存在于 `handler_plans.go`。
- `wc -l` 确认 `handler.go` 降为 849 行，新增 `handler_plans.go` 177 行。
- `git diff --check` 通过，没有空白错误。

## 测试

```bash
go test -count=1 ./pkg/api/doccreation
```

结果：通过。

```bash
go test -count=1 ./pkg/api/... ./pkg/agent/...
```

结果：通过。

## 构建

```bash
go build ./cmd/server
```

结果：通过。构建后根目录生成未追踪 `server` 二进制，已删除，未纳入提交。

## Diff 审阅

`git diff -- pkg/api/doccreation/handler.go pkg/api/doccreation/handler_plans.go` 显示本次为机械搬迁：

- `handler.go` 删除 Plan 生命周期和 Plan web/snapshot handler。
- `handler_plans.go` 新增同一批函数。
- `RegisterRoutes` 未变更。

## 未验证项

未做真实 HTTP 冒烟，因为本次只拆分同包文件，不改变路由注册、请求 DTO、响应 DTO 或 Service 调用。
