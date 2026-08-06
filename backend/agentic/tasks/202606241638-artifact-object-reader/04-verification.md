# 验证记录

## 静态检查

- `gofmt -w pkg/api/artifact/service.go pkg/api/artifact/object_reader.go pkg/api/artifact/service_m2_test.go pkg/api/router.go`
  - 结果：通过。
- `rg -n "pkg/storage/s3|s3client|ArtifactObjectReader|NewS3ArtifactObjectReader|ReadArtifactObject|\\.Download\\(" pkg/api/artifact pkg/api/router.go --glob '*.go'`
  - 结果：`pkg/api/artifact/service.go` 不再直接依赖 `pkg/storage/s3`；S3 依赖只保留在 `object_reader.go` adapter 和 router 既有依赖字段中。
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

本切片是后端 service 依赖边界重构，没有改 HTTP 路由、响应结构或前端页面。症状级验证以 service 级行为回归为准：

- object-key artifact 下载会调用 `ArtifactObjectReader`。
- object-key artifact 缺少 reader 时返回 `ErrArtifactContentMissing`。
- inline content 仍优先于 object-key，且不会调用 reader。

这些行为已由新增单元测试覆盖。
