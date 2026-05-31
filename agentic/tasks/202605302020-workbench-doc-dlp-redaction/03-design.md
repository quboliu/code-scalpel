# 03 方案设计

## 方案选择

采用“本地 deterministic scanner + semantic context rules + LLM reviewer seam”的标准方案。

理由：

- 真实 LLM redaction 如果直接把原文发给 LLM，本身会造成敏感数据出站，违反 DLP 初衷。
- deterministic scanner 可以本地完成 API key、JWT、email、UUID、password/token 行、customer/client/codename 等上下文识别。
- LLM reviewer 只作为接口预留，未来只能接收已脱敏文本或最小化 redacted candidate，不能接收原始 secret。

## 数据模型

新增：

- `DLPScanRun`：一次 scan/redact 的审计记录，保存 scope、mode、hash、finding count、policy、metadata，不保存原文。
- `DLPFinding`：finding 明细，保存类型、严重度、detector、offset、line、replacement、redacted preview、evidence hash，不保存原始敏感值。

## 后端模块

新增 `pkg/dlp`：

- `Service.Scan(ctx, ScanRequest) ScanResult`
- `Service.Redact(ctx, ScanRequest) RedactionResult`
- `SemanticReviewer` interface，默认 nil。
- 默认 detector：API key、AWS key、JWT、PEM block、password/token/secret assignment、email、UUID、customer/client/codename 上下文行。

## API

新增 route：

- `POST /doc-creation/drafts/:id/dlp-scan`
- `POST /doc-creation/drafts/:id/dlp-redact`

DTO：

- scan/redact request 支持 `revision_id`、`mode`、`apply`。
- response 返回 scan run、findings、redacted markdown；redact apply 成功时返回新 revision。

## 模板保存接入

`CreateTemplateFromDraft(... sanitize=true)`：

1. 先执行现有 Workbench provenance 清理。
2. 再执行 DLP redaction。
3. 持久化 DLP scan run 与 findings，scope=`template_create`。
4. 模板版本 body 使用 redacted markdown。
5. response 返回 DLP scan 摘要和 findings。

## 权限

- scan：需要 readable draft 权限。
- redact/apply：需要 editable draft 权限。
- template_create：沿用现有 owner/edit 权限。

## 回滚方案

- API 层可停止调用 DLP endpoints。
- 模板创建可临时把 `sanitize=false` 作为逃生，但默认 UI 仍应开启。
- DB 回滚：可保留 DLP 表不读；若必须删除，先确认没有审计依赖。

## 灰度建议

- 先默认 deterministic scanner。
- LLM reviewer behind feature flag，默认关闭。
- 先在模板创建、联网搜索出站前 gate 使用；再推广到所有 agent tool output。

## 监控观察点

- scan run 数量、finding 类型分布、高危 finding 数。
- redaction apply revision 数。
- DLP 误报/漏报反馈。
- 未来 LLM reviewer 调用数与失败率。
