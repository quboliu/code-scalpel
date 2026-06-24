# 需求分析

## 背景

`doccreation` 已完成 Diagram asset 写入 seam 与 response 表面的局部收口，但 `PublishDraftResponse` 仍直接复用 `space` module 的 response DTO 与 mapper。

按当前领域词表，`PublishDraftToSpace` 历史代码标识符实际表达的是 **Export to Space**：把 Bucket 中的 Document 归入某个 Codeset 的 Space 文件树。这个动作属于 Workbench Doc 的用户流程，HTTP response 不应要求 `doccreation` 的 handler/dto 直接认识 `space` 的 Go response interface。

## 目标

- `PublishDraftResponse` 使用 `doccreation` 自有 Space item / revision response DTO。
- `PublishDraft` handler 不再调用 `spaceapi.ToItemResponse` / `spaceapi.ToRevisionResponse`。
- `pkg/api/doccreation/dto.go` 不再因为 `PublishDraftResponse` import `pkg/api/space`。
- 外部 JSON 字段保持兼容，尤其是 `space_item` 与 `space_revision`。

## 非目标

- 不改 `/doc-creation/drafts/:id/publish` route、request body 或 response JSON。
- 不改 `PublishDraftToSpace` 历史方法名；Publish / Export to Space 命名债后续单独处理。
- 不改 `doccreation.Service` 对 `spaceapi.PublishGeneratedMarkdownRequest` 和 `spaceapi` error 的写入 seam 依赖。
- 不处理 `doccreation` 对 `doccollection` response DTO 的剩余依赖。
- 不处理 GitHub/Dependabot 安全告警。

## 用户故事

1. 作为维护者，我希望 Workbench Doc 的 Export to Space response 由 `doccreation` 自己表达，以便后续调整 Space module response 时不牵动 Doc Workbench handler。
2. 作为前端调用方，我希望 `publishDraft` 返回的 `space_item` / `space_revision` JSON 不变，以便发布对话框和 smoke 脚本不受影响。
3. 作为测试维护者，我希望 Space response mapper 在 `doccreation` 内有局部测试，以便字段兼容性不依赖跨 module mapper。

## 输入与输出

- 输入：`doccreation` PublishDraft handler/dto、`space` response DTO 与 mapper、前端 `DocCreationPublishResponse`、`workbench-doc-publish-smoke` 字段断言。
- 输出：doccreation-local Space publish response DTO、mapper、测试与任务文档。

## 影响范围

- 后端代码：
  - `pkg/api/doccreation/dto.go`
  - `pkg/api/doccreation/handler.go`
  - `pkg/api/doccreation/dto_test.go`
- 不涉及数据库 schema、部署脚本、配置或前端代码。

## 约束

- `space_item` 与 `space_revision` JSON 字段保持兼容。
- `metadata` / `content_meta` 空值 fallback 继续返回 `{}`。
- 时间格式保持 `2006-01-02T15:04:05Z`。
- `spaceapi` 仍可存在于 `service.go` / `service_test.go`，因为那是写入 request 与错误映射 seam，本轮不处理。

## 风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 本地 mapper 漏字段 | 发布对话框或 smoke 缺字段 | 对照 `space.ToItemResponse` / `ToRevisionResponse` 完整迁移并补测试 |
| JSON fallback 漂移 | metadata 解析异常 | 测试覆盖空 metadata / content_meta fallback |
| 范围扩大到写入 seam | 改动变大且风险上升 | 本轮只收 response 表面 |

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | handler/dto 不再依赖 `space` response DTO / mapper | `rg` 确认 `handler.go` / `dto.go` 无 `spaceapi` / `ToItemResponse` / `ToRevisionResponse` |
| AC-2 | response JSON 兼容 | DTO 字段保留原 JSON tag，mapper 测试覆盖核心字段与 JSON fallback |
| AC-3 | 回归通过 | `go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server` 通过 |
