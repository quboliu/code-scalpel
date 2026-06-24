# 方案设计

## 候选方案

### 方案 A：继续直接使用 `*s3.Client`

- 优点：零改动。
- 缺点：Interface 继续过宽，API diagramset 被 storage adapter 类型污染。
- 结论：不采用。

### 方案 B：只抽出 delete store

- 优点：能测试 delete cascade。
- 缺点：handler 仍直接依赖 S3 client，thumbnail proxy 和 delete cascade 会走两套 store 语义。
- 结论：不采用。

### 方案 C：新增 thumbnail object store seam

- 优点：Interface 直接表达 thumbnail proxy/delete 需要的能力；避免泄漏 `s3.ObjectInfo`；fake store 可覆盖 delete cascade；router 保持 composition root。
- 缺点：需要新增一个小 adapter 文件。
- 结论：采用。

## 最终方案

新增 `pkg/api/diagramset/thumbnail_store.go`：

```go
type ThumbnailObjectInfo struct {
    ETag string
}

type ThumbnailObjectStore interface {
    Stat(ctx context.Context, key string) (ThumbnailObjectInfo, error)
    Download(ctx context.Context, key string) (io.ReadCloser, error)
    Delete(ctx context.Context, key string) error
}

func NewS3ThumbnailObjectStore(client *s3.Client) ThumbnailObjectStore
```

然后：

- `Service.thumbStore` 改为 `ThumbnailObjectStore`。
- `WithThumbnailStore` 接收 `ThumbnailObjectStore`。
- `Handler.Thumbnail` 调用 `store.Stat` 和 `store.Download`。
- `Service.Delete` 调用 `store.Delete`。
- Router 调用 `diagramset.NewS3ThumbnailObjectStore(r.s3Client)`。
- 新增测试覆盖 owner delete 时删除 thumbnail object，和 store delete 失败不阻断 diagram 删除。

## 实施切片

1. 文档切片：落需求、现状、设计和命令记录。
2. Thumbnail store 切片：新增 Interface 与 S3 adapter。
3. Service/Handler 切片：替换 `thumbStore` 字段类型和调用方法。
4. Router 切片：改 composition root 注入。
5. 测试切片：新增 fake store delete cascade 测试。
6. 验证切片：运行目标测试、API/agent 回归、server build 和 diff 检查。

## 接口和数据结构变更

- `WithThumbnailStore` 参数从 `*s3.Client` 改为 `ThumbnailObjectStore`。
- 新增 `NewS3ThumbnailObjectStore`。
- HTTP response、数据库 schema、thumbnail key 字段不变。

## 兼容性

- 无 S3 client 时 `NewS3ThumbnailObjectStore(nil)` 返回 nil，保持 feature dormant。
- ETag 仍来自 S3 `StatObject` 的 ETag。
- Download 仍使用 S3 `Download`。
- Delete 仍 best-effort，不改变删除 diagram 的成功条件。

## 回滚方案

如回归失败，可恢复 `thumbStore *s3.Client`、`WithThumbnailStore(*s3.Client)` 和 handler/service 对 S3 client 的直接调用，删除新 adapter 与测试。无数据迁移。

## 验证方案

- `rg` 检查 `pkg/api/diagramset/service.go` 不再 import `pkg/storage/s3`。
- `go test -count=1 ./pkg/api/diagramset`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
