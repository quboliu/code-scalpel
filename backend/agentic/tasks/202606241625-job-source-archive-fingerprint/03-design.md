# 方案设计

## 候选方案

### 方案 A：只把 `StatObject` 抽成 interface

- 优点：改动最小。
- 缺点：job Service 仍知道 S3 object key 与 ETag/size 拼接规则，Interface 仍偏浅。
- 结论：不采用。

### 方案 B：新增 `SourceArchiveFingerprinter`

- 优点：Interface 直接表达 job 业务所需能力；key 规则和 fingerprint 规则集中到 adapter；测试可用 fake 覆盖 source unchanged。
- 缺点：需要新增一个 adapter 文件并更新 router 组装。
- 结论：采用。

### 方案 C：把 fingerprint 逻辑移到 `pkg/storage/s3`

- 优点：对象存储路径和 metadata 更接近 S3 包。
- 缺点：`pkg/storage/s3` 会开始知道 job/source archive 业务语义，反向污染底层 adapter。
- 结论：不采用。

## 最终方案

在 `pkg/api/job` 内新增：

```go
type SourceArchiveFingerprinter interface {
    CurrentFingerprint(ctx context.Context, projectID uuid.UUID) (string, error)
}
```

并新增 S3 adapter：

```go
func NewS3SourceArchiveFingerprinter(client *s3.Client) SourceArchiveFingerprinter
```

adapter 内部：

- nil client 返回 nil，保持 S3 未配置时不写 `CommitHash` 的兼容行为。
- 使用 `s3.GenerateProjectSourcePath(projectID.String())` 生成现有 object key。
- 使用 `StatObject` 读取 metadata。
- ETag 为空时 fallback 为 `no-etag`。
- 输出 `<etag>:<size>`。

`Service` 改为持有 `sourceArchive SourceArchiveFingerprinter`，`Create` 调用 `sourceArchive.CurrentFingerprint(ctx, projectID)`。

## 实施切片

1. 文档切片：落需求、现状、设计和命令记录。
2. Source archive adapter 切片：新增 Interface 与 S3 adapter。
3. Service 切片：替换 `*s3.Client` 字段和 `currentSourceFingerprint`。
4. Router 切片：composition root 中传 `job.NewS3SourceArchiveFingerprinter(r.s3Client)`。
5. 测试切片：新增 sqlite service 测试，覆盖 fingerprint 写入、source unchanged、force。
6. 验证切片：运行目标测试、API/agent 回归、server build 和 diff 检查。

## 接口和数据结构变更

- `job.NewService` 第二参数从 `*s3.Client` 改为 `SourceArchiveFingerprinter`。
- 新增 `NewS3SourceArchiveFingerprinter`。
- HTTP DTO、数据库 schema 和 job row 字段不变。

## 兼容性

- zip upload 项目有 S3 adapter 时，`CommitHash` 仍按原规则写入。
- S3 未配置时，zip upload 创建 job 仍可继续，只是不写 `CommitHash`。
- `Force=true` 仍跳过 source unchanged 冲突。
- active job 冲突逻辑不变。

## 回滚方案

如回归失败，可恢复 `Service` 持有 `*s3.Client` 和 `currentSourceFingerprint`，router 重新传 `r.s3Client`，删除新 adapter 与测试。无数据迁移。

## 验证方案

- `rg` 检查 `pkg/api/job/service.go` 不再 import `pkg/storage/s3`。
- `go test -count=1 ./pkg/api/job`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
