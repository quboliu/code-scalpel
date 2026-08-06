# 方案设计

## 候选方案

### 方案 A：一次拆完整个 `handler.go`

可以快速降低主文件体量，但会同时移动 Plan、Paradigm、DLP、Trace、Proposal 等多个 HTTP 表面，审查成本高。

### 方案 B：先拆 Document / Draft / Revision handler

移动文件顶部连续的 Document lifecycle handler 到 `handler_documents.go`。优点是范围清楚、行为面可控，下一步可继续按 Plan、Preset、Comment、Paradigm 等切片推进。

### 方案 C：只移动 Draft alias handler

改动更小，但不会明显降低 `handler.go` 复杂度。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `pkg/api/doccreation/handler_documents.go`。
2. 从 `handler.go` 移动 Document / Draft / Revision handler。
3. 调整 imports。
4. `gofmt`。
5. 运行聚焦测试、相关包测试、server build 和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/handler_documents.go`
- 修改文件：`pkg/api/doccreation/handler.go`
- 新增任务文档：`agentic/tasks/202606241942-doccreation-handler-documents-layout/`

## 接口与数据结构变更

无。路由、HTTP status、response DTO、错误文案和 service 调用保持不变。

## 兼容性

方法仍属于 `doccreation.Handler`，`RegisterRoutes` 调用不变；外部客户端无感知。

## 回滚方案

如测试或构建失败，删除 `handler_documents.go`，把方法搬回 `handler.go` 并恢复 imports。

## 验证方案

- `gofmt -w pkg/api/doccreation/handler.go pkg/api/doccreation/handler_documents.go`
- `rg` 检查目标 handler 所在文件。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- 删除可能生成的未跟踪 `server` 二进制。
- `git diff --check`
