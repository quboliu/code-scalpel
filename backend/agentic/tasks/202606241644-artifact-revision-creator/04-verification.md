# 验证记录

## 静态检查

- `gofmt -w pkg/api/artifact/service.go pkg/api/artifact/service_m2_test.go pkg/api/router.go`
  - 结果：通过。
- `rg -n "pkg/api/generation|generationapi|RevisionRunCreator|revisionCreator|CreateRevisionRunFromArtifact|ErrArtifactRevisionUnavailable" pkg/api/artifact pkg/api/router.go --glob '*.go'`
  - 结果：`pkg/api/artifact/service.go` 不再直接 import `pkg/api/generation`；generation 依赖只保留在 handler 的错误映射 / response mapper 与 router 真实组装处。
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

## 症状级验证说明

本切片是后端 service 依赖 interface 重构，没有改变 HTTP route、请求体、响应结构或 generation 内部 revision 克隆逻辑。症状级验证以 service 级行为回归为准：

- `CreateRevisionRun` 会把 artifact id、user id、comment 原样转发给 `RevisionRunCreator`。
- 缺少 `RevisionRunCreator` 时返回稳定 sentinel `ErrArtifactRevisionUnavailable`。
- `RevisionRunCreator` 返回的错误会原样透传给 handler 继续做既有 HTTP 映射。

这些行为已由新增单元测试覆盖。
