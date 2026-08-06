# 02 现状分析

## 当前实现

- `DocCreationPlan.WebPolicy` 已存在，支持 `off/ask/auto`。
- `evidence_refs` 和 trace panel 已存在，但外部网页证据仍未落地。
- Stage 2 已新增 DLP scan/redact service，可以在出站前 redaction。
- 当前没有 web search adapter、snapshot fetcher、SSRF guard、snapshot 表或 API。

## 关键代码位置

- `pkg/api/doccreation/service.go`：plan ownership、DLP persistence、plan_json mutation。
- `pkg/api/doccreation/handler.go`：doc creation routes。
- `pkg/api/doccreation/dto.go`：API DTO。
- `internal/models/doc_creation.go` / 新模型文件：持久化 search run / snapshot。
- `web/app/src/app/(dashboard)/workbench/doc/page.tsx`：Workbench Doc UI。

## 风险

- SSRF：必须阻止本地网段、loopback、link-local、non-http(s)。
- 敏感数据出站：query 必须先走 DLP。
- 证据不可重放：必须保存 content hash 和 snapshot text/excerpt。
