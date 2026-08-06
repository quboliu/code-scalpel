# 方案设计

## 候选方案

### 方案 A：在 `doccreation` 复制 PublishDraft 所需的 Space response DTO 与 mapper

优点：handler/dto 脱离 `space` response Go interface；外部 JSON 不变；切片小。

缺点：字段重复，需要本地测试守住兼容性。

### 方案 B：type alias 包装 `space` response DTO

优点：改动最少。

缺点：Go interface 仍依赖 `space`，没有真正加深 module。

## 最终方案

采用方案 A，只覆盖 `PublishDraftResponse` 需要的 Space item / revision response 形状。

新增 doccreation-local response 类型：

- `PublishedSpaceItemResponse`
- `PublishedSpaceRevisionResponse`

新增 mapper：

- `toPublishedSpaceItemResponse(*models.ProjectSpaceItem) PublishedSpaceItemResponse`
- `toPublishedSpaceRevisionResponse(*models.ProjectSpaceRevision) PublishedSpaceRevisionResponse`

handler 使用本地 mapper：

```go
c.JSON(http.StatusCreated, PublishDraftResponse{
    Document:      toDocumentResponse(doc, revision),
    Revision:      toRevisionResponse(revision),
    SpaceItem:     toPublishedSpaceItemResponse(item),
    SpaceRevision: toPublishedSpaceRevisionResponse(spaceRevision),
})
```

## 实施切片

1. 在 `dto.go` 定义本地 Space publish response DTO 与 mapper。
2. 修改 `PublishDraftResponse` 字段类型。
3. 修改 handler，移除 `spaceapi` response mapper import。
4. 补 mapper 单元测试，覆盖 UUID 指针字段、metadata fallback、content_meta fallback、时间格式。
5. 跑局部与宽回归。

## 接口与数据结构变更

- Go 内部 DTO 类型变化。
- HTTP JSON 不变。
- 数据库 schema 不变。

## 兼容性

- `space_item` 字段继续包含原有 JSON tag。
- `space_revision` 字段继续包含原有 JSON tag。
- 前端 `DocCreationPublishResponse` 无需修改。

## 回滚方案

- `PublishDraftResponse` 字段类型改回 `spaceapi.SpaceItemResponse` / `spaceapi.RevisionResponse`。
- handler 改回调用 `spaceapi.ToItemResponse` / `spaceapi.ToRevisionResponse`。
- 删除本地 mapper 测试。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
- `rg` 确认 `handler.go` / `dto.go` 不再 import space response mapper。
