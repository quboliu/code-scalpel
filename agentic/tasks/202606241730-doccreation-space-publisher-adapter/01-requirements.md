# 需求分析

## 背景

`doccreation` 的 HTTP response 表面已经从 `diagramset`、`space`、`doccollection` 的 Go DTO 中收口出来，但 `PublishDraftToSpace` 的 service 写入 seam 仍直接依赖 `spaceapi.PublishGeneratedMarkdownRequest` 与 `spaceapi` 错误类型。

按领域词表，`PublishDraftToSpace` 历史代码名实际是 **Export to Space**：把 Bucket 中的 Document 归入某个 Codeset 的 Space 文件树。这个动作属于 Doc Workbench 流程，`doccreation.Service` 应表达自己需要的写入 interface，由 adapter 负责与 `space` module 对接。

## 目标

- `doccreation.Service` 不再 import `pkg/api/space`。
- `SpacePublisher` 使用 doccreation 自有 request 类型。
- 新增 adapter，把 doccreation request 转成 `spaceapi.PublishGeneratedMarkdownRequest`。
- `spaceapi` 错误映射集中到 adapter，service 只面对 doccreation 自身错误语义。
- router 通过 adapter 注入真实 `space.Service`。

## 非目标

- 不改 `/doc-creation/drafts/:id/publish` route、request body 或 response JSON。
- 不改 `space` module 的 service、DTO 或错误定义。
- 不改历史方法名 `PublishDraftToSpace`；Publish / Export to Space 命名债后续单独处理。
- 不处理 GitHub/Dependabot 安全告警。

## 用户故事

1. 作为维护者，我希望 `doccreation.Service` 的 Export to Space 写入 seam 只表达 Doc Workbench 需要的能力，以便后续 `space` module request/error 调整不直接牵动创作台核心 service。
2. 作为测试维护者，我希望 fake publisher 使用 doccreation 自有 request，以便 service 测试不需要 import `space` module。
3. 作为运行时集成者，我希望 router 仍能用真实 `space.Service`，以便现有 Export to Space 行为不变。

## 输入与输出

- 输入：当前 `SpacePublisher` interface、`PublishDraftToSpace`、`spaceapi.PublishGeneratedMarkdownRequest` 与 `spaceapi` 错误类型。
- 输出：doccreation-local publish request、Space adapter、更新后的 router 注入、测试与任务文档。

## 影响范围

- 后端代码：
  - `pkg/api/doccreation/service.go`
  - `pkg/api/doccreation/service_test.go`
  - `pkg/api/doccreation/space_publish_adapter.go`
  - `pkg/api/router.go`
- 不涉及数据库 schema、配置、部署脚本或前端代码。

## 约束

- Export to Space 行为保持：path/content/visibility/overwrite/source session/metadata 全部透传。
- 错误映射保持：冲突 → `ErrSpacePublishConflict`，权限/项目不存在 → `ErrProjectNotFound`，非法路径/内容/大小 → `ErrInvalidRequest`。
- `spaceapi` 只能集中出现在 adapter 文件和 router 构造真实 `space.Service` 的上下文。

## 风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| adapter 漏字段 | Export to Space 丢 metadata 或路径行为异常 | service 测试继续断言 fake request，adapter 转换补单元测试 |
| 错误映射漂移 | handler 返回状态码变化 | adapter error mapper 单元测试覆盖原映射 |
| 过度扩大范围 | 引入 `space` module 行为变化 | 本轮只加 adapter，不改 `space` |

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | `service.go` 不再依赖 `spaceapi` | `rg` 确认 `service.go` 无 `spaceapi` / `pkg/api/space` |
| AC-2 | adapter 保持字段与错误映射 | 单元测试覆盖 request 转换和 error mapping |
| AC-3 | 回归通过 | `go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server` 通过 |
