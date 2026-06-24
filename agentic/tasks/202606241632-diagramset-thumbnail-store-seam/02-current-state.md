# 现状分析

## 当前实现位置

- `pkg/api/diagramset/service.go`
  - import `pkg/storage/s3`。
  - `Service` 字段 `thumbStore *s3.Client`。
  - `WithThumbnailStore(store *s3.Client)` 直接注入 S3 client。
  - `Delete` 使用 `s.thumbStore.Delete(context.Background(), row.Thumbnail)`。
- `pkg/api/diagramset/handler.go`
  - `Thumbnail` 直接访问 `h.service.thumbStore`。
  - 调用 `StatObject` 生成 ETag 条件响应。
  - 调用 `Download` stream SVG。
- `pkg/api/router.go`
  - 在 `r.s3Client != nil` 时调用 `diagramSetService.WithThumbnailStore(r.s3Client)`。
  - 同时 thumbnail runner 继续拿 `r.s3Client` 写预渲染对象。

## 关键路径

1. Thumbnail runner 在后台渲染并写 thumbnail object。
2. API diagramset `ThumbnailRef` 根据 user visibility 与 thumbnail status 返回 object key。
3. Handler 从 thumbnail store stat/download object，并设置 cache/security response headers。
4. Service 删除 diagram 后，best-effort 删除 thumbnail object，失败只 warn。

## 已知问题

- API diagramset Module 为了三个窄能力持有完整 S3 client Interface。
- Handler/service 直接知道 S3 method 名称和 `s3.ObjectInfo` 的存在。
- 现有测试覆盖 `ThumbnailRef` 权限，但没有覆盖 delete cascade 对 thumbnail store 的调用。

## 上下游影响

- Router 需要改为传 `diagramset.NewS3ThumbnailObjectStore(r.s3Client)`。
- Handler 和 Service 可以继续共用同一个 `thumbStore` 字段，但字段类型改为 Interface。
- Thumbnail runner 不在本切片范围内，仍使用 concrete S3 client。
- `pkg/storage/s3.Client` 不需要修改。

## 结论

Thumbnail object store 是一个真实 seam：API diagramset 只需要 stat/download/delete thumbnail object，而对象存储实现可以变化。把 seam 放在 `pkg/api/diagramset` 内可提升 locality：thumbnail proxy、delete cascade 和测试共享同一小 Interface。
