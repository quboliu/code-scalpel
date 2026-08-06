# 方案设计

## 候选方案

### 方案 A：只新增 request adapter，但 service 仍映射 `spaceapi` errors

优点：改动略少。

缺点：`service.go` 仍 import `spaceapi`，没有真正收口。

### 方案 B：doccreation 拥有 request，并由 adapter 同时映射错误

优点：`doccreation.Service` 不再知道 `space` request/error interface；adapter 是唯一对接点；fake publisher 更聚焦。

缺点：需要新增 adapter 和 error mapping 测试。

## 最终方案

采用方案 B。

新增 doccreation-local request：

```go
type PublishGeneratedMarkdownRequest struct {
    Path            string
    Content         string
    Visibility      string
    ChangeSummary   string
    Overwrite       bool
    SourceSessionID *uuid.UUID
    Metadata        map[string]any
}
```

修改 `SpacePublisher`：

```go
type SpacePublisher interface {
    PublishGeneratedMarkdown(ctx context.Context, projectID, userID uuid.UUID, req PublishGeneratedMarkdownRequest) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error)
}
```

新增 adapter：

- `NewSpaceGeneratedMarkdownPublisher(*space.Service) SpacePublisher`
- adapter 转换 request，并把 `spaceapi` errors 映射成 `doccreation` errors。

## 实施切片

1. 在 `service.go` 定义本地 request 并移除 `spaceapi` import。
2. `PublishDraftToSpace` 使用本地 request，错误直接返回 adapter 映射后的错误。
3. 新增 `space_publish_adapter.go`。
4. 修改 router 注入 adapter。
5. 修改 service fake publisher 和测试。
6. 补 adapter error mapping 测试。
7. 跑局部与宽回归。

## 接口与数据结构变更

- Go 内部 interface 变化。
- HTTP route/request/response JSON 不变。
- 数据库 schema 不变。

## 兼容性

- 真实运行仍通过 `space.Service.PublishGeneratedMarkdown` 写入 Codeset Space。
- 错误语义保持此前 `mapSpacePublishError` 的结果。

## 回滚方案

- router 改回直接注入 `spaceService`。
- `SpacePublisher` 改回 `spaceapi.PublishGeneratedMarkdownRequest`。
- 恢复 service 内 `mapSpacePublishError` 对 `spaceapi` 错误的识别。
- 删除 adapter 文件和 adapter 测试。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
- `rg` 确认 `pkg/api/doccreation/service.go` 不再 import `spaceapi`。
