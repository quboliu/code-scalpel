# 方案设计

## 候选方案

### 方案 A：直接把 `*s3.Client` 改成有 `Download` 方法的接口

优点：改动最小。

缺点：接口仍暴露对象流、关闭责任和 S3 下载语义，API service 仍然知道基础设施细节，结构收益有限。

### 方案 B：定义 artifact object content reader

优点：接口只表达 artifact service 真正需要的能力：通过 object key 读取 artifact 内容 bytes。S3 流读取、关闭、`io.ReadAll` 被藏在 adapter 中，测试可以用极小 fake 覆盖。

缺点：需要新增一个 adapter 文件，并调整 router 组装。

## 最终方案

采用方案 B。

新增 `ArtifactObjectReader`：

```go
type ArtifactObjectReader interface {
    ReadArtifactObject(ctx context.Context, objectKey string) ([]byte, error)
}
```

新增 S3 adapter：

```go
func NewS3ArtifactObjectReader(client *s3.Client) ArtifactObjectReader
```

`artifact.Service` 改为持有 `artifactObjects ArtifactObjectReader`，`DownloadArtifact` 在 object-key 分支调用 `ReadArtifactObject`。

## 实施切片

1. 增加 `object_reader.go`，定义接口与 S3 adapter。
2. 修改 `artifact.Service` 字段、constructor 和下载逻辑。
3. 修改 router 注入：`artifactapi.NewS3ArtifactObjectReader(r.s3Client)`。
4. 在 artifact API 测试中补 `generation_artifacts` / `generation_runs` 最小表结构。
5. 增加 object-key 下载和缺少 reader 的回归测试。

## 接口与数据结构变更

- `artifact.NewService` 第三个参数从 `*s3.Client` 改为 `ArtifactObjectReader`。
- 对外 HTTP API、数据库 schema、响应结构不变。

## 兼容性

- 现有 `NewService(db, nil, nil)` 调用保持可用，因为 `nil` 可作为接口参数传入。
- router 仍从同一个 `r.s3Client` 构造 adapter，运行期行为不变。

## 回滚方案

- 回退 `object_reader.go`、`service.go`、`router.go` 的接口化改动。
- 删除新增测试和测试 DDL。

## 验证方案

- `go test -count=1 ./pkg/api/artifact`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
- 用 `rg` 检查 `pkg/api/artifact/service.go` 不再直接 import S3 client。
