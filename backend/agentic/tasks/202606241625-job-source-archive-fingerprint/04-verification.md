# 验证记录

## 静态检查

- `rg -n "pkg/storage/s3|s3\\.Client|SourceArchiveFingerprinter|NewS3SourceArchiveFingerprinter|CurrentFingerprint|currentSourceFingerprint" pkg/api/job pkg/api/router.go --glob '*.go'`
  - 结果：`pkg/api/job/service.go` 不再 import `pkg/storage/s3`；S3 concrete 依赖只保留在新的 `source_archive.go` adapter 和 router composition root。
- `git diff --check`
  - 结果：通过。

## 自动化测试

- `go test -count=1 ./pkg/api/job`
  - 首次执行失败：sqlite 测试库没有 Postgres `gen_random_uuid()` 默认值，导致新建 job 的 ID 没有按生产库方式生成，随后按 ID 查询失败。
  - 修正：测试 DB 注册 `job_service_generate_uuid` create callback，为 sqlite 测试中的新 job 填 UUID。
  - 复测结果：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
  - 结果：通过。
  - 覆盖：API 与 agent 相关回归。

## 构建验证

- `go build ./cmd/server`
  - 结果：通过。

## 人工检查

- `SourceArchiveFingerprinter` 的 Interface 只暴露 `CurrentFingerprint(ctx, projectID)`，job Service 不再知道 S3 object key 和 metadata 拼接细节。
- `NewS3SourceArchiveFingerprinter(nil)` 返回 nil，保持 S3 未配置时不写 `CommitHash` 的兼容行为。
- S3 adapter 内仍使用 `s3.GenerateProjectSourcePath(projectID.String())` 与 `StatObject`，保持原对象 key 和 metadata 来源。
- ETag 为空时 fallback 为 `no-etag` 的旧规则保留。
- `Force=true` 时仍允许相同 source fingerprint 创建新 job。

## 结论

验证通过。本切片把 job 创建流程的对象存储知识收口到 source archive fingerprint adapter，同时锁住 source unchanged 的关键行为。
