# 方案设计

## 候选方案

### 方案 A：保持现状

不拆 Proposal trace 测试。优点是零改动；缺点是 `service_test.go` 继续混杂 trace 与 apply 测试。

### 方案 B：移动 trace 测试

新增 `service_trace_test.go`，移动 3 个 `GetProposalTrace` 服务测试。共享 fixture 留在 `service_test.go`。

### 方案 C：同时移动 Proposal apply 测试

优点是一次减少更多行数；缺点是 Proposal apply 是另一个更大的测试簇，会扩大本切片范围。

## 最终方案

采用方案 B。

理由：

- 三个测试都围绕 `GetProposalTrace` 读取 / 合成 trace graph 的行为。
- 变更只涉及测试文件移动，风险低。
- 与既有 `service_generation_test.go`、`service_diagram_assets_test.go` 等拆分风格一致。

## 实施切片

1. 新增 `pkg/api/doccreation/service_trace_test.go`。
2. 移动 3 个 Proposal trace 测试。
3. 添加最小 imports：`testing`、`uuid`、`models`。
4. 运行 gofmt、定位检查、测试、构建和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/service_trace_test.go`
- 修改文件：`pkg/api/doccreation/service_test.go`

## 接口 / 数据结构变更

无。

## 兼容性

测试函数名保持不变，Go test 发现与执行行为保持不变。

## 回滚方案

如验证失败，将 3 个测试函数放回 `service_test.go` 并删除 `service_trace_test.go`。

## 验证方案

- `rg -n "GetProposalTraceReturnsOwnedSessionSteps|GetProposalTraceWithoutSessionReturnsEmptySteps|GetProposalTraceReturnsPersistedGraphEvents" pkg/api/doccreation/*test.go`
- `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_trace_test.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
