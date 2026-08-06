# 交付总结

## 任务目标

把 `doccreation` 的 Export to Space 写入 seam 从 `spaceapi` request/error 中解耦出来，让 `doccreation.Service` 拥有自己的发布请求类型，并由 adapter 负责对接真实 `space.Service`。

## 实施内容

- 在 `pkg/api/doccreation/service.go` 新增 `PublishGeneratedMarkdownRequest`，并让 `SpacePublisher` 使用该本地类型。
- 新增 `pkg/api/doccreation/space_publish_adapter.go`，集中完成 doccreation request 到 `spaceapi.PublishGeneratedMarkdownRequest` 的转换，以及 `spaceapi` 错误到 `doccreation` 错误语义的映射。
- 修改 `pkg/api/router.go`，通过 `doccreationapi.NewSpaceGeneratedMarkdownPublisher(spaceService)` 注入真实 Space publisher。
- 更新 `pkg/api/doccreation/service_test.go` 的 fake publisher，使 service 测试不再 import `spaceapi`。
- 新增 `pkg/api/doccreation/space_publish_adapter_test.go`，覆盖字段透传和错误映射。

## 验证结果

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- `rg` 确认 `service.go` 与 `service_test.go` 不再直接依赖 `pkg/api/space`。

## 风险与回滚

主要风险是 adapter 漏传字段或错误映射漂移。本轮已用 adapter 单元测试覆盖字段透传与原错误映射。若需回滚，可删除 adapter，恢复 `SpacePublisher` 使用 `spaceapi.PublishGeneratedMarkdownRequest`，并把 `mapSpacePublishError` 放回 `service.go`。

## 闭环结论

本任务已闭环。`doccreation` 对 `space` 的写入依赖已收口到 adapter，HTTP JSON、数据库 schema、`space` module 实现均未变更。
