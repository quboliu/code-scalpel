# 方案设计

## 候选方案

### 方案 A：保持现状

不拆 preview 测试。优点是零改动；缺点是 `service_test.go` 继续混杂 preview、source/evidence、template recommendation 等测试。

### 方案 B：移动 preview 测试

新增 `service_preview_test.go`，移动 operation intent 与 `renderProposalPreview` 相关 5 个测试。共享 helper 留在原 package 内继续复用。

### 方案 C：同时移动 proposal render 的所有 helper 测试

优点是可以进一步聚合 markdown heading、diagram block 等测试；缺点是本切片当前只识别到 preview 行为测试，扩大范围容易混入后续 markdown helper 整理。

## 最终方案

采用方案 B。

理由：

- 5 个测试都直接围绕 Proposal preview 或其 operation intent 输入。
- 变更只涉及测试文件移动，风险低。
- 与既有 `service_trace_test.go`、`service_generation_test.go`、`service_proposal_apply_test.go` 的拆分风格一致。

## 实施切片

1. 新增 `pkg/api/doccreation/service_preview_test.go`。
2. 移动 5 个 preview / intent 测试。
3. 添加最小 imports：`strings`、`testing`、`uuid`、`models`。
4. 运行 gofmt、定位检查、测试、构建和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/service_preview_test.go`
- 修改文件：`pkg/api/doccreation/service_test.go`

## 接口 / 数据结构变更

无。

## 兼容性

测试函数名保持不变，Go test 发现与执行行为保持不变。

## 回滚方案

如验证失败，将 5 个测试函数放回 `service_test.go` 并删除 `service_preview_test.go`。

## 验证方案

- `rg -n "TestOperationTypeForIntent|TestRenderProposalPreview" pkg/api/doccreation/*test.go`
- `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_preview_test.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
