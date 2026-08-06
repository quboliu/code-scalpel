# 验证记录

## 静态检查

- `gofmt -w pkg/api/artifact/handler.go pkg/api/artifact/dto.go pkg/api/artifact/service.go pkg/api/artifact/generation_revision_creator.go pkg/api/artifact/service_m2_test.go pkg/api/router.go`
  - 结果：通过。
- `rg -n "pkg/api/generation|generationapi|ToGenerationRunResponse|ErrGeneration|NewGenerationRevisionRunCreator|ArtifactRevisionRunResponse|artifactRevisionErrorResponse" pkg/api/artifact pkg/api/router.go --glob '*.go'`
  - 结果：`pkg/api/artifact/handler.go` 不再 import generation；generation 依赖只保留在 router 组装、`generation_revision_creator.go` adapter 和兼容性测试中。
- `git diff --check`
  - 结果：通过，无空白错误。

## 自动化测试

- `go test -count=1 ./pkg/api/artifact`
  - 结果：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
  - 结果：通过。

## 构建验证

- `go build ./cmd/server`
  - 结果：通过。

## 契约验证

新增 `TestArtifactRevisionRunResponseMatchesGenerationJSON`，以原 `generation.ToGenerationRunResponse` 为 oracle，对 artifact revision response 进行 JSON 等价校验，覆盖：

- run 基础字段
- `reference_document_ids`
- `request_config` / `context_plan`
- started / completed / created / updated 时间格式
- diagram set 嵌套摘要
- source job 嵌套摘要

## 症状级验证说明

本切片是后端 HTTP 表面依赖收口，不改变 route、请求体、状态码或 JSON 字段。症状级验证以 handler 错误映射和 response contract 单元测试为准：

- generation sentinel 经 adapter 翻译为 artifact sentinel。
- handler 只依赖 artifact sentinel 生成既有 HTTP status 和 error message。
- artifact revision response JSON 与原 generation response JSON 等价。
