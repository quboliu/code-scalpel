# 方案设计

## 候选方案

### 方案一：Template handler 与 Paradigm handler 合并

模板与写作范式概念相近，可以放入 `handler_paradigms.go`。

优点：领域概念接近。

缺点：`handler_paradigms.go` 已经承载 11 个写作范式 handler，再加入模板列表和从 Draft 创建模板会扩大职责。

### 方案二：Template handler 独立成文件

新增 `handler_templates.go`，只承载模板列表与从 Draft 创建模板。

优点：与 Service 层 `templates.go` 对齐，局部性强。

缺点：文件数量增加一个，但命名清楚。

## 最终方案

采用方案二。新增 `pkg/api/doccreation/handler_templates.go`，同包迁移 Template handler。`RegisterRoutes` 保持在 `handler.go`，路由声明不变。

## 实施切片

1. 创建任务文档。
2. 新增 `handler_templates.go`，迁移 Template handler。
3. 从 `handler.go` 删除原函数。
4. `gofmt` 格式化。
5. 执行测试、构建与 diff 检查。
6. 补齐验证与交付文档，提交并推送。

## 接口与数据结构变更

无。HTTP 路由、请求 DTO、响应 DTO、Service 调用和错误处理均保持不变。

## 兼容性

所有 handler 仍是 `*Handler` 方法且处于同一包内，调用方无感知。

## 回滚方案

若验证失败，将 `handler_templates.go` 中函数搬回 `handler.go`，删除新文件并重新格式化。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
