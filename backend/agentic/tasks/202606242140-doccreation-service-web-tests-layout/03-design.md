# 方案设计

## 候选方案

### 方案 A：保持现状

不拆 web 测试。优点是零改动；缺点是 `service_test.go` 继续承载外部上下文测试，后续阅读成本高。

### 方案 B：拆 web search / discovery / URL guard 测试

新增 `service_web_test.go`，移动四个 web 相关测试。fake adapter 仍留在 `service_test.go`。

### 方案 C：同时移动 fake adapter

把 `fakeWebSearchAdapter` 与 `fakeWebSnapshotFetcher` 也移动到 `service_web_test.go`。优点是 web 文件更自包含；缺点是 shared fixture 区域会被改动更多，且需要确认没有其他测试复用。

## 最终方案

采用方案 B。

理由：

- 测试函数本身形成清晰 web 上下文簇。
- 不移动 fake adapter，可把本切片限制为测试函数归位。
- 后续如果 `service_test.go` 顶部 helper 需要专门整理，可另起切片处理。

## 实施切片

1. 新增 `pkg/api/doccreation/service_web_test.go`。
2. 移动四个 web 相关测试函数。
3. 添加最小 imports：`context`、`errors`、`strings`、`testing`、`uuid`、`internal/models`。
4. 运行 gofmt、定位检查、测试、构建和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/service_web_test.go`
- 修改文件：`pkg/api/doccreation/service_test.go`

## 接口 / 数据结构变更

无。

## 兼容性

测试函数名保持不变，Go test 发现与执行行为保持不变。

## 回滚方案

如验证失败，将四个测试函数放回 `service_test.go` 并删除 `service_web_test.go`。

## 验证方案

- `rg -n "RunPlanWebSearch|DiscoverPlanProjects|validatePublicHTTPURL" pkg/api/doccreation/*test.go`
- `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_web_test.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
