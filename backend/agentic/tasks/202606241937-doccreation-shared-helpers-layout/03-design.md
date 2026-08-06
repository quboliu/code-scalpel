# 方案设计

## 候选方案

### 方案 A：按 helper 类型拆成多个文件

例如 `json_helpers.go`、`normalizers.go`、`diagram_usage.go`。优点是更细；缺点是本轮会产生多个浅文件，增加跳转，且这些 helper 当前还没有足够深的独立 interface。

### 方案 B：统一移动到 `shared_helpers.go`

把跨领域 helper 从 `service.go` 移到一个共享 helper 文件。优点是让 `service.go` 迅速回到 seam/wiring 角色，同时不制造过多浅文件。后续如果某组 helper 长出更深 Module，再从 shared helpers 中拆出。

### 方案 C：暂不动 helper，直接转向 `handler.go`

可以开始处理更大的文件，但 `service.go` 还没真正收尾，会让后续入口判断继续混乱。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `pkg/api/doccreation/shared_helpers.go`。
2. 从 `service.go` 移动 shared helper。
3. 调整 `service.go` imports。
4. `gofmt`。
5. 运行聚焦测试、相关包测试、server build 和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/shared_helpers.go`
- 修改文件：`pkg/api/doccreation/service.go`
- 新增任务文档：`agentic/tasks/202606241937-doccreation-shared-helpers-layout/`

## 接口与数据结构变更

无。函数签名、helper 行为、JSON key、错误值均保持不变。

## 兼容性

函数仍在 `doccreation` package 内；调用者无需改动。

## 回滚方案

如测试或构建失败，删除 `shared_helpers.go`，把 helper 放回 `service.go` 并恢复 imports。

## 验证方案

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/shared_helpers.go`
- `rg` 检查目标 helper 所在文件。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- 删除可能生成的未跟踪 `server` 二进制。
- `git diff --check`
