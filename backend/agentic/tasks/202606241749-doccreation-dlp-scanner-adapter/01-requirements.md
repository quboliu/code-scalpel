# 需求分析

## 背景

Doc Workbench 的主闭环是 Document → Plan → Proposal → Revision。ADR 0008 明确 DLP 属于按需抽屉/弹层能力，不应把主 service 变成 DLP implementation 的宿主。

当前 `doccreation.Service` 直接持有 `*dlp.Service`，并在 `runAndPersistDLP` 里构造 `dlp.ScanRequest`、读取 `dlp.RedactionResult`、遍历 `dlp.Finding`、依赖 `dlp.SeverityHigh/Medium/Low`。这让 Document 的 DLP 持久化流程知道了太多 DLP Module 的内部 interface。

## 目标

- `pkg/api/doccreation/service.go` 不再 import `pkg/dlp`。
- `doccreation` 定义自己需要的 DLP scanner interface、request、result、finding 类型。
- 新增 adapter，把 `pkg/dlp.Service` 转换成 `doccreation` 的 scanner interface。
- router 用 adapter 注入带 LLM reviewer 的真实 DLP implementation。
- DLP scan/redact/template sanitize/web search query redact 行为保持。

## 非目标

- 不改 DLP 检测规则、语义 reviewer、replacement 规则或 severity 字符串。
- 不改 HTTP route、request body、response JSON。
- 不改数据库 schema 或 DLP 表结构。
- 不处理 GitHub/Dependabot 安全告警。

## 用户故事

1. 作为维护者，我希望 Doc Workbench 的 DLP 持久化流程只面对“扫描并返回可落库结果”的 interface，而不是知道 `pkg/dlp` 的 request/result 结构。
2. 作为集成者，我希望 router 仍能接入真实 `dlp.Service` 和 LLM reviewer，以保持现有语义 reviewer 状态与脱敏质量。
3. 作为测试维护者，我希望 adapter 字段透传有独立测试，DLP Module 未来内部结构调整时只改 adapter。

## 输入与输出

- 输入：当前 `runAndPersistDLP`、`WithDLPService`、`dlp.Service.Redact`、`dlp.RedactionResult`。
- 输出：doccreation-local DLP scanner interface、adapter、router 注入更新、adapter 测试、任务文档。

## 影响范围

- 后端代码：
  - `pkg/api/doccreation/service.go`
  - `pkg/api/doccreation/dlp_adapter.go`
  - `pkg/api/doccreation/dlp_adapter_test.go`
  - `pkg/api/router.go`
- 不涉及前端、数据库、生产配置或部署脚本。

## 约束

- `ScanDraftDLP` 与 `RedactDraftDLP` 响应保持原 JSON。
- DLP run 的 `PolicyJSON`、`MetadataJSON`、finding records 字段保持。
- `semantic_reviewer_status` 继续写入 run metadata。
- 当 scanner 未显式注入时，`NewService` 与 nil scanner fallback 仍使用默认 DLP scanner。

## 风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| adapter 漏字段 | DLP findings 落库不完整 | adapter 单元测试覆盖 finding、policy、hash、redacted text |
| severity 映射漂移 | high/medium/low 计数错误 | 保持 severity 字符串，局部测试覆盖原 DLP workflow |
| router 注入遗漏 reviewer | `semantic_reviewer_status` 退化 | router 改为 `NewDocumentDLPScanner(dlp.NewService(...))` |

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | `service.go` 不再依赖 `pkg/dlp` | `rg` 确认 `pkg/api/doccreation/service.go` 无 `pkg/dlp` / `dlp.` |
| AC-2 | adapter 字段透传 | 新增 adapter 测试覆盖 result/finding/policy 字段 |
| AC-3 | 回归通过 | `go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/dlp`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server` 通过 |
