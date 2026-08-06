# 方案设计

## 候选方案

### 方案一：评论 handler 并入 Document handler 文件

评论属于 Document 协作能力，可以放入 `handler_documents.go`。

优点：和 Document 生命周期靠近。

缺点：`handler_documents.go` 已承载 Draft / Document / Revision，继续加入评论会扩大文件职责。

### 方案二：评论 handler 独立成文件

新增 `handler_comments.go`，只承载评论线程 list/create/reply/resolve。

优点：文件小且概念聚焦，协作问题可直接定位。

缺点：文件数量增加，但命名明确。

## 最终方案

采用方案二。新增 `pkg/api/doccreation/handler_comments.go`，同包迁移评论线程 handler。`RegisterRoutes` 保持在 `handler.go`，不变更路由声明。

## 实施切片

1. 创建任务文档。
2. 新增 `handler_comments.go`，迁移评论 handler。
3. 从 `handler.go` 删除原函数。
4. `gofmt` 格式化。
5. 执行测试、构建与 diff 检查。
6. 补齐验证与交付文档，提交并推送。

## 接口与数据结构变更

无。HTTP 路由、请求 DTO、响应 DTO 与 Service 调用均保持不变。

## 兼容性

所有函数仍是 `*Handler` 方法且处于同一包内，调用方无感知。

## 回滚方案

若验证失败，将 `handler_comments.go` 中函数搬回 `handler.go`，删除新文件并重新格式化。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
