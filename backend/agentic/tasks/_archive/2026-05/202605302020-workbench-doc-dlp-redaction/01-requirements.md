# 01 需求分析

## 背景

Workbench Doc 后续要接入联网搜索、外部网页快照、自动发现项目和 LLM 语义处理。当前只在“保存为模板”时做规则型 provenance 清理，无法回答：哪些敏感信息被发现、是否已脱敏、是否可以安全出站、DLP 过程是否可审计。

## 目标

1. 建立语义级 DLP / LLM 脱敏基础设施：统一 scanner/redactor seam，默认 deterministic，预留 LLM reviewer 但不得把原文直接送给 LLM。
2. 新增 DLP 审计表，记录 scan run 与 finding，但不保存原始敏感值。
3. 给 Workbench Doc draft 提供 scan/redact API。
4. 保存为模板时接入 DLP redaction，替代“只清 UUID/citation”的浅清理。
5. DLP 事件必须能被后续 trace graph、联网搜索和模板流程复用。

## 非目标

- 本阶段不调用真实外部 LLM provider。
- 本阶段不做企业级 DLP policy 管理后台。
- 本阶段不保证 100% 识别所有自然语言隐私实体；先提供标准 seam、审计、默认规则与语义上下文规则。

## 输入输出

- 输入：draft markdown / revision markdown / template body。
- 输出：DLP scan run、finding 列表、redacted markdown、可选 redaction revision。

## 影响范围

- 后端模型与 AutoMigrate。
- `pkg/api/doccreation` DTO、handler、service、测试。
- 新模块 `pkg/dlp`。
- 前端 API 类型与 Workbench Doc 保存模板/DLP 控制区。

## 风险

- P 级：新增数据库表与公共 API。
- 敏感数据：finding 不得存原文，只存 hash、replacement、redacted preview 与类型。
- 外部 LLM：未来接 LLM reviewer 时必须只使用已脱敏文本或最小化 redacted candidate，不得传原文。

## 验收标准

- `dlp_scan_runs` / `dlp_findings` 已迁移。
- `POST /doc-creation/drafts/:id/dlp-scan` 返回 finding 与 redacted preview，不修改文档。
- `POST /doc-creation/drafts/:id/dlp-redact` 支持 `apply=false` 预览和 `apply=true` 写入新 revision。
- `CreateTemplateFromDraft` 在 `sanitize=true` 时执行 DLP redaction 并返回 DLP 结果摘要。
- finding 不包含原始 secret/API key/email/token 文本。
- 有 Go 测试覆盖 scanner、API service、模板创建接入。
