# 方案设计

## 候选方案

### 方案 A：只把 `dlpSeverityCounts` 改成 string 计数，保留 `*dlp.Service`

优点：改动很小。

缺点：`service.go` 仍构造 `dlp.ScanRequest` 并读 `dlp.RedactionResult`，seam 仍 shallow。

### 方案 B：doccreation 拥有 DLP scanner interface，并由 adapter 包装 `dlp.Service`

优点：`doccreation.Service` 只面对“可扫描并返回可落库结果”的 interface；`pkg/dlp` 类型集中在 adapter；测试 surface 更接近 Document DLP 持久化需求。

缺点：需要新增 adapter 类型与字段透传测试，并更新 router 注入。

## 最终方案

采用方案 B。

新增 doccreation-local interface：

```go
type DocumentDLPScanner interface {
    Redact(ctx context.Context, req DocumentDLPScanRequest) (*DocumentDLPRedactionResult, error)
    ReviewerStatus() string
}
```

本地 request/result/finding 只保留 Doc Workbench 落库所需字段：

- text/scope/mode
- input hash / redacted hash / redacted text / policy JSON
- finding type / detector / severity / label / offsets / replacement / preview / evidence hash / metadata

新增 adapter：

- `NewDocumentDLPScanner(*dlp.Service) DocumentDLPScanner`
- `newDefaultDocumentDLPScanner() DocumentDLPScanner`
- adapter 内部调用 `dlp.Service.Redact` 并转换结果。

## 实施切片

1. 在 `service.go` 增加 `DocumentDLPScanner` interface 与本地 result 类型，移除 `pkg/dlp` import。
2. 新增 `dlp_adapter.go`，集中 `pkg/dlp` 依赖与转换。
3. `NewService` 和 nil fallback 改用默认 adapter。
4. `WithDLPService` 改为 `WithDLPScanner`。
5. router 改为 `WithDLPScanner(NewDocumentDLPScanner(dlp.NewService(...)))`。
6. 更新 `dlpSeverityCounts` 入参为本地 finding 类型。
7. 新增 adapter 测试并跑回归。

## 接口与数据结构变更

- Go 内部注入 interface 变化。
- HTTP route/request/response JSON 不变。
- 数据库 schema 不变。

## 兼容性

`NewService` 仍默认启用规则型 DLP scanner；router 仍在 DeepSeek 可用时注入带 LLM reviewer 的真实 scanner。测试中未显式注入 scanner 的流程继续可用。

## 回滚方案

- 恢复 `Service.dlpService *dlp.Service`、`WithDLPService` 和 `dlp.NewService()` fallback。
- 删除 `dlp_adapter.go` 与 adapter 测试。
- `runAndPersistDLP` 改回直接调用 `s.dlpService.Redact(ctx, dlp.ScanRequest{...})`。

## 验证方案

- `rg -n "pkg/dlp|\\bdlp\\." pkg/api/doccreation/service.go`
- `rg -n "pkg/dlp|\\bdlp\\." pkg/api/doccreation --glob '*.go'`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/dlp`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
