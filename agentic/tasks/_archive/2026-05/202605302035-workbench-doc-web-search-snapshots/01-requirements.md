# 01 需求分析

## 背景

Workbench Doc PRD 要求支持联网搜索和外部网页快照校验。Stage 1 已提供 trace graph，Stage 2 已提供 DLP gate。本阶段在 DLP 之后接入 web search / snapshot，避免原始用户草稿、项目名、客户信息或 secret 直接出站。

## 目标

1. 新增 plan-level 联网搜索 API。
2. 搜索 query 必须先经过 DLP redaction。
3. 外部 URL snapshot 必须有 SSRF 防护、timeout、max bytes、content hash、fetched_at。
4. 搜索 run 与 snapshot 持久化，后续 proposal evidence 可引用。
5. Workbench Doc UI 可触发联网搜索并看到 snapshot 状态。

## 非目标

- 本阶段不做商业搜索 provider 账号管理。
- 本阶段不做 robots/copyright 全策略管理；先做快照 hash、摘要和可追踪 evidence。
- 本阶段不让 agent 自动无限制浏览网页。

## 验收标准

- `POST /doc-creation/plans/:id/web-search` 可创建 search run 和 snapshots。
- `GET /doc-creation/web-snapshots/:id` 可读取用户自己的 snapshot。
- Search query 会先生成 DLP scan run，并以 redacted query 传给 adapter。
- Snapshot fetcher 阻止 localhost/private IP/non-http(s)，限制超时和大小。
- Plan JSON 记录 web search run 和 snapshot IDs。
- 有 Go test 覆盖 DLP redaction、snapshot persistence、plan_json evidence。
