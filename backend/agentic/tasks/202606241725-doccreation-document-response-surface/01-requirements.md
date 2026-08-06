# 需求分析

## 背景

`doccreation` 已经连续收口 Diagram 与 Space publish response 表面，但 Document response 仍直接复用 `doccollection` module 的 Go DTO 与 mapper。

Doc Workbench 的 Document 是创作流程核心实体。`doccreation` 的 HTTP interface 应由自身表达 Document 的 response shape，而不是要求 handler/dto 直接知道 `doccollection` 的 response interface。

## 目标

- `doccreation` 为 Document item response 拥有自己的 Go DTO 与 mapper。
- `DocumentResponse.Document` 使用本地 DTO，而非 `doccollectionapi.DocumentResponse`。
- `listDocuments` 使用本地 mapper，而非 `doccollectionapi.ToDocumentResponse`。
- `pkg/api/doccreation/dto.go` 与 `handler.go` 不再 import `pkg/api/doccollection`。
- 外部 JSON 字段保持兼容。

## 非目标

- 不修改 `/doc-creation/drafts` / `/doc-creation/documents` route、request body 或 response JSON。
- 不修改 `doccollection` module 的公开 DTO 或 mapper。
- 不处理 Document owner/visibility 的 P 级数据模型收敛。
- 不补齐前端 `DocumentItem` 中当前后端未返回的可选 fork / bound template 字段。
- 不处理 GitHub/Dependabot 安全告警。

## 用户故事

1. 作为维护者，我希望 Doc Workbench 的 Document response 由 `doccreation` 自己表达，以便后续调整 `doccollection` 资产管理 response 时不牵动创作台 handler。
2. 作为前端调用方，我希望 drafts/documents 接口返回的 JSON 不变，以便 Workbench Doc 列表、编辑器和发布流程不受影响。
3. 作为测试维护者，我希望 Document response mapper 在 `doccreation` 内有局部测试，以便字段兼容性不依赖跨 module mapper。

## 输入与输出

- 输入：`doccreation` handler/dto、`doccollection` `DocumentResponse` 与 `ToDocumentResponse`、前端 `DocCreationDocumentResponse` / `DocumentItem` 类型。
- 输出：doccreation-local Document item response DTO、mapper、测试与任务文档。

## 影响范围

- 后端代码：
  - `pkg/api/doccreation/dto.go`
  - `pkg/api/doccreation/handler.go`
  - `pkg/api/doccreation/dto_test.go`
- 不涉及数据库 schema、配置、部署脚本或前端代码。

## 约束

- JSON 字段保持与现有 `doccollection.ToDocumentResponse` 兼容。
- `tags` 空值 fallback 为 `[]`。
- `content` / `attachments` 空值 fallback 为 `{}`。
- 没有 `published_revision_id` 时 `has_unpublished_changes` 继续为 `true`。
- 时间格式保持 `2006-01-02T15:04:05Z`。

## 风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 本地 mapper 漏字段 | Workbench Doc 前端缺字段 | 对照 `doccollection.ToDocumentResponse` 完整迁移并补测试 |
| fallback 行为漂移 | 前端解析 tags/content/attachments 异常 | 测试覆盖空 JSON fallback |
| 范围扩大到数据模型 | 改动变大且风险上升 | 本轮只收 HTTP response 表面 |

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | `handler.go` / `dto.go` 不再依赖 `doccollection` response DTO / mapper | `rg` 确认无 `doccollectionapi` / `ToDocumentResponse` |
| AC-2 | response JSON 兼容 | 本地 DTO 保留原 JSON tag，mapper 测试覆盖核心字段与 fallback |
| AC-3 | 回归通过 | `go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server` 通过 |
