# 方案设计

## 候选方案

### 方案 A：保持现状

不拆 generation 测试。优点是零改动；缺点是 `service_test.go` 继续承载不相关测试簇。

### 方案 B：只移动测试，保留 fake adapter 在 `service_test.go`

优点是 diff 更小；缺点是新测试文件仍依赖综合测试文件里的专用 fake adapter，locality 不完整。

### 方案 C：移动测试与 fake adapter

新增 `service_generation_test.go`，移动 `fakeDocAgentRunner` 与 2 个 Doc Agent runner 相关 `GeneratePlan` 测试。共享 fixture 留在 `service_test.go`。

## 最终方案

采用方案 C。

理由：

- `fakeDocAgentRunner` 只服务 Doc Agent runner 相关 generation 测试。
- 测试 adapter 与测试放在同一文件，Interface 使用方式更清晰。
- 只移动测试 implementation，不改变 production seam。
- 与既有 `service_diagram_assets_test.go`、`service_space_export_test.go` 等拆分风格一致。

## 实施切片

1. 新增 `pkg/api/doccreation/service_generation_test.go`。
2. 移动 `fakeDocAgentRunner` 与 2 个 generation 测试。
3. 添加最小 imports：`context`、`encoding/json`、`strings`、`testing`、`uuid`、`models`。
4. 运行 gofmt、定位检查、测试、构建和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/service_generation_test.go`
- 修改文件：`pkg/api/doccreation/service_test.go`

## 接口 / 数据结构变更

无。

## 兼容性

测试函数名保持不变，Go test 发现与执行行为保持不变。

## 回滚方案

如验证失败，将 `fakeDocAgentRunner` 与 2 个测试函数放回 `service_test.go` 并删除 `service_generation_test.go`。

## 验证方案

- `rg -n "fakeDocAgentRunner|GeneratePlanUsesDocAgentRunnerResult|GeneratePlanStripsDocAgentConversationalPreamble" pkg/api/doccreation/*test.go`
- `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_generation_test.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
