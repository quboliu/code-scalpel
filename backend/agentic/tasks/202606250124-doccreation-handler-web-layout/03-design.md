# 方案设计：集中 Web / Discovery handler Module

## 候选方案

### 方案 A：不移动 handler

保持 `handler_plans.go` 现状。

- 优点：零改动。
- 缺点：Plan handler 文件继续混入外部取证入口，Locality 不足。

### 方案 B：新增 `handler_web.go` 并移动三个 handler

迁移：

- `RunPlanWebSearch`
- `DiscoverPlanProjects`
- `GetWebSnapshot`

### 方案 C：连同 route 注册也重排

同时调整 `handler.go` 的 route 注册分组顺序，让 Web / Discovery 路由集中。

- 优点：视觉上更清晰。
- 缺点：不必要扩大 diff；本轮核心是 handler 文件归属。

## 最终方案

采用方案 B。它把 Web / Discovery HTTP Interface 的 Implementation 从 Plan handler 文件中移出，同时保持 route 注册和 method Interface 不变。

## Module / Interface / Adapter 说明

- `handler_web.go` 是 Web / Discovery handler Module。
- Interface 是 handler 方法名、路由注册引用、HTTP 状态码、request / response JSON contract。
- Implementation 是 request binding、调用 service、mapper 输出和错误处理。
- 本轮不新增 Adapter，也不改变 seam。
- 预期 Leverage：route 注册和客户端不变，维护者可按文件名定位 Web / Discovery handler。
- 预期 Locality：Web / Discovery 的 handler、DTO、service 文件命名对齐。

## 实施切片

1. 创建任务文档。
2. 新增 `handler_web.go`，迁移三个 handler。
3. 从 `handler_plans.go` 删除已迁移 handler。
4. 运行 gofmt、符号分布检查、测试和构建。
5. 补齐验证与交付文档，提交并推送。

## 兼容性

- handler 方法名不变。
- route 注册不变。
- JSON request / response contract 不变。
- service 调用不变。

## 回滚方案

本切片为纯布局重构，可直接 revert commit。由于不改 schema、路由或业务语义，无数据回滚需求。

## 验证方案

- `gofmt -w pkg/api/doccreation/handler_plans.go pkg/api/doccreation/handler_web.go`
- `rg -n "RunPlanWebSearch|DiscoverPlanProjects|GetWebSnapshot" pkg/api/doccreation`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
