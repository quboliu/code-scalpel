# 方案设计

## 候选方案

### 方案 A：保持现状

不移动 `PublishDraft`。

优点：零改动。

缺点：Export to Space 的 handler Implementation 继续留在 Document CRUD 文件中，降低 locality；后续维护者需要在多个概念文件间跳转。

### 方案 B：只移动 handler implementation

新增 `handler_space_export.go`，只移动 `PublishDraft`，不改 route、方法名、DTO 或 service 调用。

优点：变更小，Interface 稳定；Export to Space 相关 handler / DTO / service / test 文件命名趋于一致。

缺点：历史方法名 `PublishDraft` 仍带 Publish 字样，但这是既有契约，本轮不处理命名债。

## 最终方案

采用方案 B。

本轮只调整 Implementation 归属，不移动外部 seam。`Handler.PublishDraft` 的 Interface 仍是现有 route registration 所依赖的 Go method，JSON contract 仍由 `PublishDraftRequest` 和 `PublishDraftResponse` 表达。

## 实施切片

1. 创建任务文档。
2. 新增 `pkg/api/doccreation/handler_space_export.go`。
3. 将 `PublishDraft` 从 `handler_documents.go` 移到新文件。
4. 运行 `gofmt`。
5. 用 `rg` 检查 handler 分布与 route 注册。
6. 运行测试、构建和 diff 检查。
7. 补齐验证与交付文档，提交并推送。

## 变更点

- 新增：`pkg/api/doccreation/handler_space_export.go`
- 修改：`pkg/api/doccreation/handler_documents.go`

## 接口与数据结构变更

无。

## 兼容性

兼容。Go package 内方法可跨文件定义，route 仍引用同一个 `h.PublishDraft`。HTTP 行为、错误文案、response body 和 service method 均不变。

## 回滚方案

如验证失败，将 `PublishDraft` 放回 `handler_documents.go`，删除 `handler_space_export.go`，重新运行验证。

## 验证方案

- `rg -n "PublishDraft|PublishDraftToSpace|handler_space_export|/drafts/:id/publish" pkg/api/doccreation`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
