# 02 现状分析

## 当前实现

- `CreateTemplateFromDraftRequest.Sanitize` 只控制 `generalizeTemplateMarkdown` 内的 `sanitizeWorkbenchTemplateMarkdown`。
- 当前 sanitizer 会移除 Workbench citation section、diagram marker、citation footnote、citation marker，并把 UUID 替换成 `{{ project_or_asset_id }}`。
- 没有 DLP 专用 package。
- 没有 `dlp_scan_runs` / `dlp_findings` 表。
- 没有 draft-level scan/redact API。
- `DocAgentRunner` 的 agent input 会包含 document markdown；后续联网搜索和 LLM 能力如果直接复用，会有敏感数据出站风险。
- Stage 1 已提供 `agent_trace_events` / `agent_trace_edges`，DLP 后续可作为 `namespace=dlp` event 接入。

## 关键代码位置

- `pkg/api/doccreation/service.go`：模板创建、现有 sanitizer、draft document/revision mutation。
- `pkg/api/doccreation/handler.go`：doc creation routes。
- `pkg/api/doccreation/dto.go`：请求/响应 DTO。
- `internal/models/doc_creation.go`：Doc Creation 模型。
- `cmd/server/main.go`：AutoMigrate。
- `web/app/src/app/(dashboard)/workbench/doc/page.tsx`：Workbench Doc UI。
- `web/app/src/lib/api.ts`：前端 API 类型与 client。

## 已知问题

- 当前 sanitizer 没有检测 API key、JWT、password、client/customer/project codename、email 等敏感内容。
- 当前没有 redaction 审计记录，无法说明“为什么被替换”。
- 当前模板保存 response 只有 `removed_markers`，粒度不足。
- 当前没有“预览脱敏结果”和“应用脱敏为新 revision”的能力。
