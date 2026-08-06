# 验证记录

## 静态检查

- `gofmt -w pkg/api/studio/service.go pkg/api/studio/asset_adapters.go pkg/api/studio/handler_test.go pkg/api/studio/service_test.go pkg/api/router.go`
  - 结果：通过。
- `rg -n "pkg/api/(diagramset|doccollection|label)|diagramset\\.|doccollection\\.|label\\." pkg/api/studio pkg/api/router.go --glob '*.go'`
  - 结果：`pkg/api/studio/service.go` 不再 import diagramset / doccollection / label；concrete 依赖集中在 `asset_adapters.go`、router wiring 和集成测试。
- `git diff --check`
  - 结果：通过，无空白错误。

## 自动化测试

- `go test -count=1 ./pkg/api/studio`
  - 第一次结果：失败，fake fixture 使用了旧字段 `PublishedVersionNo`。
  - 修复：改为当前 model 字段 `PublishedVersionID`。
  - 第二次结果：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
  - 结果：通过。

## 构建验证

- `go build ./cmd/server`
  - 结果：通过。

## 症状级验证说明

本切片是后端 service 依赖 interface 重构，没有改变 `/studio/assets` 的 route、query、response JSON、排序、分页、搜索、状态过滤或标签过滤行为。症状级验证以现有 handler 集成测试和新增 service fake provider 测试为准：

- 现有 handler 集成测试继续覆盖 owner scope、搜索、分页、状态过滤、标签装饰。
- 新增 service 测试验证 Studio 聚合逻辑可通过 fake provider 运行，不再需要装配 diagramset/doccollection/label concrete service。
- unknown/non-owned label 仍返回空结果，不泄露资产存在性。
