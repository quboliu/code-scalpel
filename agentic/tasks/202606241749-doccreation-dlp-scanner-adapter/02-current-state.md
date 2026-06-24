# 现状分析

## 当前实现位置

- `pkg/api/doccreation/service.go`
  - import `pkg/dlp`
  - `Service.dlpService *dlp.Service`
  - `NewService` 默认 `dlp.NewService()`
  - `WithDLPService(*dlp.Service)` 注入真实 DLP implementation
  - `runAndPersistDLP` 直接调用 `s.dlpService.Redact(ctx, dlp.ScanRequest{...})`
  - `dlpSeverityCounts([]dlp.Finding)` 直接依赖 `dlp.Severity*`
- `pkg/api/router.go`
  - 构造 `dlp.NewService(dlp.WithSemanticReviewer(...))`
  - 直接传给 `docCreationService.WithDLPService(...)`

## 关键路径

1. `ScanDraftDLP` / `RedactDraftDLP` / `CreateTemplateFromDraft` / `RunPlanWebSearch` 取得目标 markdown 或 query。
2. `runAndPersistDLP` 调用 DLP implementation，取得 redacted text 与 findings。
3. Doc Workbench 将结果写入 `dlp_scan_runs` 与 `dlp_findings`。
4. handler 仍从 models 转 response JSON。

## 已知问题

当前 seam 是 shallow interface：

- `doccreation.Service` 需要知道 `dlp.ScanRequest`、`dlp.RedactionResult`、`dlp.Finding` 与 severity 常量。
- 删除 `dlp.Service` 字段后，复杂度会在 DLP 写入路径里集中为“扫描并可落库的结果”，说明当前 concrete dependency 没有提供 locality。
- router 注入与 service fallback 都直接 new `dlp.Service`，真实 implementation 分散在两个位置。

## 上下游影响

- 上游：`pkg/dlp` 不变。
- 下游：HTTP JSON、DLP 表结构、handler response 不变。
- 收口后：`pkg/dlp` 只出现在 `dlp_adapter.go`、adapter 测试和 router 构造真实 implementation 的位置。
