# 现状分析

## 当前实现位置

DLP 相关逻辑当前在 `pkg/api/doccreation/service.go`：

- `DocumentDLPScanner`
- `DocumentDLPScanRequest`
- `DocumentDLPRedactionResult`
- `DocumentDLPFinding`
- `DocumentDLPSeverityHigh` / `Medium` / `Low`
- `ScanDraftDLP`
- `RedactDraftDLP`
- `draftMarkdownForDLPWithDB`
- `runAndPersistDLP`
- `dlpSeverityCounts`

底层 `pkg/dlp` adapter 已在 `pkg/api/doccreation/dlp_adapter.go`，测试在 `dlp_adapter_test.go` 和 `service_test.go`。

## 关键路径

主要入口：

- `POST /doc-creation/drafts/:id/dlp-scan` → `ScanDraftDLP`
- `POST /doc-creation/drafts/:id/dlp-redact` → `RedactDraftDLP`

复用路径：

- `CreateTemplateFromDraft` 调用 `runAndPersistDLP` 清理待创建模板内容。
- `GenerateWebSearchForPlan` 调用 `runAndPersistDLP` 清理 web search query。

## 已知问题

- `service.go` 仍是包内最大文件，DLP 的安全/脱敏路径夹在 Document/Proposal helper 之前。
- DLP adapter 已经独立成 `dlp_adapter.go`，但 DLP interface 和执行方法仍留在 `service.go`，locality 不完整。
- `dlpSeverityCounts` 的测试位于 `dlp_adapter_test.go`，说明 DLP 行为已有聚焦测试，适合做低风险文件搬迁。

## 上下游影响

本片只移动同 package 符号，不改变可见性、方法名、参数或返回值。handler、adapter、templates、web search 和测试应保持不变。

## 领域与 ADR 依据

- `CONTEXT.md` 没有单独定义 DLP 术语；本片不新增领域词条。
- ADR 0008 指出 Doc Workbench 中 DLP 属于按需抽屉/弹层，不应淹没主闭环。本片后端文件布局与该方向一致，但不改变 UI 或产品行为。
