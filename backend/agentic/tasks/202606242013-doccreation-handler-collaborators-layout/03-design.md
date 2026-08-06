# 方案设计

## 候选方案

### 方案一：Collaborator handler 并入 Document handler 文件

协作者属于 Document 协作能力，可以放入 `handler_documents.go`。

优点：与 Draft 路由靠近。

缺点：`handler_documents.go` 已承载 Document / Draft / Revision 生命周期，继续加入协作者会扩大职责。

### 方案二：Collaborator handler 独立成文件

新增 `handler_collaborators.go`，只承载 list/add/remove 三个协作者入口。

优点：协作能力入口集中，文件小且局部性强。

缺点：文件数量增加一个，但命名明确。

## 最终方案

采用方案二。新增 `pkg/api/doccreation/handler_collaborators.go`，同包迁移 Collaborator handler。`RegisterRoutes` 保持在 `handler.go`，路由声明不变。

## 实施切片

1. 创建任务文档。
2. 新增 `handler_collaborators.go`，迁移 Collaborator handler。
3. 从 `handler.go` 删除原函数。
4. `gofmt` 格式化。
5. 执行测试、构建与 diff 检查。
6. 补齐验证与交付文档，提交并推送。

## 接口与数据结构变更

无。HTTP 路由、请求 DTO、响应 DTO、Service 调用和错误处理均保持不变。

## 兼容性

所有 handler 仍是 `*Handler` 方法且处于同一包内，调用方无感知。

## 回滚方案

若验证失败，将 `handler_collaborators.go` 中函数搬回 `handler.go`，删除新文件并重新格式化。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
