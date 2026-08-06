# 方案设计

## 候选方案

### 方案 A：保持现状

不拆测试。优点是零风险；缺点是 `service_test.go` 继续作为多业务簇综合文件，后续重构阅读成本高。

### 方案 B：只拆 DLP 测试

新增 `service_dlp_test.go`，移动两个 DLP 服务测试。共享 fixture 留在 `service_test.go`。

### 方案 C：同时拆 DLP + web search + discovery

一次移动 5 个左右相邻测试。优点是减少 `service_test.go` 行数更多；缺点是混合 DLP 与 web search 两个不同测试簇，review 面更大。

## 最终方案

采用方案 B。

理由：

- DLP 是清晰业务簇，已有 `dlp.go` 和 `handler_dlp.go` 对应。
- 两个测试函数移动范围小，行为漂移风险低。
- 为后续 `service_web_test.go` 拆分留下清晰增量。

## 实施切片

1. 新增 `pkg/api/doccreation/service_dlp_test.go`。
2. 移动两个 DLP 测试函数。
3. 为新文件添加最小 imports：`context`、`strings`、`testing`、`internal/models`。
4. 运行 gofmt、测试、构建和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/service_dlp_test.go`
- 修改文件：`pkg/api/doccreation/service_test.go`

## 接口 / 数据结构变更

无。

## 兼容性

测试函数名保持不变，Go test 发现与执行行为保持不变。

## 回滚方案

如验证失败，将两个测试函数放回 `service_test.go` 并删除 `service_dlp_test.go`。

## 验证方案

- `rg -n "Test.*DLP|ScanDraftDLP|RedactDraftDLP" pkg/api/doccreation/*test.go`
- `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_dlp_test.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
