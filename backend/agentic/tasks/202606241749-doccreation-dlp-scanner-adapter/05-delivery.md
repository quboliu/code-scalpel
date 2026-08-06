# 交付总结

## 任务目标

把 Doc Workbench 的 DLP 持久化流程从 `pkg/dlp` concrete implementation 中收口出来，让 `doccreation.Service` 只面对本地 `DocumentDLPScanner` interface。

## 实施内容

- 在 `service.go` 定义 `DocumentDLPScanner`、`DocumentDLPScanRequest`、`DocumentDLPRedactionResult`、`DocumentDLPFinding`。
- 新增 `pkg/api/doccreation/dlp_adapter.go`，把 `dlp.Service.Redact` 的结果转换成 doccreation-local result。
- 新增 `pkg/api/doccreation/dlp_adapter_test.go`，覆盖 policy、hash、redacted text、finding 与 severity 计数字段。
- `NewService` 默认使用 `newDefaultDocumentDLPScanner()`。
- router 中带 LLM reviewer 的 DLP implementation 改为通过 `NewDocumentDLPScanner(...)` 注入。
- 删除 `service.go` 对 `pkg/dlp` 的直接 import 和 `WithDLPService` concrete 注入。

## 验证结果

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/dlp` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- `rg` 确认 `service.go` 不再直接依赖 `pkg/dlp`。

## 风险与回滚

主要风险是 adapter 漏传 DLP finding 或 policy 字段。本轮已用 adapter 单元测试覆盖字段透传，并用原有 DLP workflow 测试覆盖 scan/redact 行为。若需回滚，可恢复 `Service.dlpService *dlp.Service`、`WithDLPService` 和直接 `dlp.ScanRequest` 调用，删除 adapter 文件与 adapter 测试。

## 闭环结论

本任务已闭环。Doc Workbench 的 DLP seam 已从 concrete `pkg/dlp.Service` 深化为本地 scanner interface，真实 implementation 集中在 adapter 与 router 注入点，HTTP 与数据库表面均未变化。
