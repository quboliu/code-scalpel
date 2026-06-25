# 方案设计

## 候选方案

### 方案一：DLP handler 并入 Document handler 文件

DLP 针对 Draft，可以放入 `handler_documents.go`。

优点：与 Draft 路由靠近。

缺点：`handler_documents.go` 已承载 Document / Draft / Revision 生命周期，继续加入 DLP 会扩大职责。

### 方案二：DLP handler 独立成文件

新增 `handler_dlp.go`，只承载 DLP scan/redact。

优点：与 Service 层 `dlp.go` 对齐，敏感信息处理入口集中。

缺点：文件数量增加一个，但职责清楚。

## 最终方案

采用方案二。新增 `pkg/api/doccreation/handler_dlp.go`，同包迁移 DLP handler。`RegisterRoutes` 保持在 `handler.go`，路由声明不变。

## 实施切片

1. 创建任务文档。
2. 新增 `handler_dlp.go`，迁移 DLP handler。
3. 从 `handler.go` 删除原函数。
4. `gofmt` 格式化。
5. 执行测试、构建与 diff 检查。
6. 补齐验证与交付文档，提交并推送。

## 接口与数据结构变更

无。HTTP 路由、请求 DTO、响应 DTO、Service 调用和错误处理均保持不变。

## 兼容性

所有 handler 仍是 `*Handler` 方法且处于同一包内，调用方无感知。

## 回滚方案

若验证失败，将 `handler_dlp.go` 中函数搬回 `handler.go`，删除新文件并重新格式化。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
