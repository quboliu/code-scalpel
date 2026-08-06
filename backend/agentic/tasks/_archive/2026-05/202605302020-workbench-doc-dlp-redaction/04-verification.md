# 04 验证

## 验证范围

本阶段验证语义级 DLP / LLM 脱敏基础闭环：scanner/redactor seam、持久化审计、draft scan/redact API、模板保存接入、Workbench Doc 前端入口。

## 已执行验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go 格式化 | `/usr/local/go/bin/gofmt -w pkg/dlp/dlp.go pkg/dlp/dlp_test.go internal/models/dlp.go cmd/server/main.go pkg/api/doccreation/dto.go pkg/api/doccreation/handler.go pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go` | 通过 |
| DLP + doccreation 测试 | `/usr/local/go/bin/go test ./pkg/dlp ./pkg/api/doccreation` | 通过：`ok pkg/dlp`、`ok pkg/api/doccreation` |
| 前端 TypeScript | `cd web/app && npm exec -- tsc --noEmit` | 通过 |

## 覆盖结论

- `pkg/dlp` 可本地识别 API key、JWT、AWS key、private key、signed URL、credential assignment、email、UUID、customer/client/codename 等语义上下文行。
- LLM reviewer seam 已预留，并通过测试确认 reviewer 只收到 redacted text，不收到原始敏感文本。
- `dlp_scan_runs` / `dlp_findings` 已加入 AutoMigrate；finding 不保存原始敏感值，只保存 replacement、hash 和 redacted preview。
- `POST /doc-creation/drafts/:id/dlp-scan` 可返回 redacted preview，不修改文档。
- `POST /doc-creation/drafts/:id/dlp-redact` 支持预览和 `apply=true` 写入新 revision。
- `CreateTemplateFromDraft(sanitize=true)` 已接入 DLP redaction，并返回 DLP scan/finding 摘要。
- Workbench Doc 保存模板区已提供 DLP 扫描、预览脱敏、应用脱敏按钮。

## 剩余风险

- 当前 LLM reviewer 只有 seam，没有真实 provider wiring；这是刻意限制，避免在 DLP gate 完成前把原文发给外部 LLM。
- 语义规则仍是启发式，后续需要 policy 管理、用户反馈和真实 LLM reviewer 灰度。
