# 方案设计

## 候选方案

### 方案 A：保持现状

不移动 fake adapter。优点是零改动；缺点是 web 测试继续依赖综合测试文件里的 fixture。

### 方案 B：移动 fake adapter 到 `service_web_test.go`

移动 `fakeWebSearchAdapter` 与 `fakeWebSnapshotFetcher`。测试函数保持原位。

### 方案 C：重构 web search 测试 fixture

把 fake adapter 抽成 helper 构造函数。优点是可读性可能更高；缺点是会扩大本切片范围，且当前重复不明显。

## 最终方案

采用方案 B。

理由：

- 两个 fake adapter 只被 `service_web_test.go` 使用。
- 移动后 web 测试文件具备完整测试 fixture，locality 更好。
- 变更只涉及测试布局，不改变 production seam。

## 实施切片

1. 将 `fakeWebSearchAdapter` 与 `fakeWebSnapshotFetcher` 移动到 `service_web_test.go`。
2. 运行 gofmt、定位检查、测试、构建和 diff 检查。

## 变更点

- 修改文件：`pkg/api/doccreation/service_test.go`
- 修改文件：`pkg/api/doccreation/service_web_test.go`

## 接口 / 数据结构变更

无。

## 兼容性

测试 fake 类型名保持不变，Go test 发现与执行行为保持不变。

## 回滚方案

如验证失败，将两个 fake adapter 放回 `service_test.go`。

## 验证方案

- `rg -n "fakeWebSearchAdapter|fakeWebSnapshotFetcher" pkg/api/doccreation/*test.go`
- `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_web_test.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
