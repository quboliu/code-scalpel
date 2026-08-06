# 方案设计

## 候选方案

### 方案一：只迁移 `/paradigms` 前缀 handler

迁移列表、详情、版本、默认版本、发布、下架和归档 handler，保留 `DistillParadigm`、`ParadigmTurn` 在总文件。

优点：路由前缀一致。

缺点：蒸馏和范式对话是写作范式工作室的核心入口，留在总文件会继续破坏局部性。

### 方案二：迁移完整写作范式 handler

迁移 `/paradigms` 前缀 handler，并将 `DistillParadigm`、`ParadigmTurn` 一并纳入。

优点：与 `CONTEXT.md` 和 ADR 0011 的领域概念一致，写作范式 HTTP 层完整集中。

缺点：新文件较大，但仍比留在总 handler 中更有局部性。

## 最终方案

采用方案二。新增 `pkg/api/doccreation/handler_paradigms.go`，集中承载写作范式相关 handler。`RegisterRoutes` 保持在 `handler.go`，路由声明不变。

## 实施切片

1. 创建任务文档。
2. 新增 `handler_paradigms.go`，迁移 11 个 Paradigm handler。
3. 从 `handler.go` 删除原函数。
4. `gofmt` 格式化。
5. 执行测试、构建与 diff 检查。
6. 补齐验证与交付文档，提交并推送。

## 接口与数据结构变更

无。HTTP 路由、请求 DTO、响应 DTO、Service 调用和错误处理均保持不变。

## 兼容性

所有 handler 仍是 `*Handler` 方法且处于同一包内，调用方无感知。

## 回滚方案

若验证失败，将 `handler_paradigms.go` 中函数搬回 `handler.go`，删除新文件并重新格式化。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
