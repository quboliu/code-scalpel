# 方案设计

## 候选方案

### 方案一：保留在 `handler.go`

让 `handler.go` 保留唯一业务 handler。

优点：少一个小文件。

缺点：`handler.go` 仍混有业务入口，和前序按领域拆分的方向不一致。

### 方案二：独立成 source handler 文件

新增 `handler_sources.go`，承载 `ListSourceDocuments`。

优点：与 `source_documents.go` 对齐，完成 `handler.go` 的业务 handler 清空。

缺点：新增一个很小的文件，但命名直接。

## 最终方案

采用方案二。新增 `pkg/api/doccreation/handler_sources.go`，迁移 `ListSourceDocuments`。`RegisterRoutes` 保持在 `handler.go`，路由声明不变。

## 实施切片

1. 创建任务文档。
2. 新增 `handler_sources.go`，迁移 `ListSourceDocuments`。
3. 从 `handler.go` 删除原函数。
4. `gofmt` 格式化。
5. 执行测试、构建与 diff 检查。
6. 补齐验证与交付文档，提交并推送。

## 接口与数据结构变更

无。HTTP 路由、响应 DTO、Service 调用和错误处理均保持不变。

## 兼容性

函数仍是 `*Handler` 方法且处于同一包内，调用方无感知。

## 回滚方案

若验证失败，将 `handler_sources.go` 中函数搬回 `handler.go`，删除新文件并重新格式化。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
