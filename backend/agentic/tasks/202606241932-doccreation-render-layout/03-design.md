# 方案设计

## 候选方案

### 方案 A：只移动 `renderProposalPreview` 相关函数

优点是改动较小。缺点是 markdown section helper、diagram block helper 仍留在 `service.go`，render 链路不完整。

### 方案 B：移动 Proposal markdown/render helper，保留通用 helper

移动 Proposal preview、section 操作、diagram block 渲染、标题/摘要 helper到 `proposal_render.go`；保留 `truncateString`、JSON helper、`cleanStringArray` 等跨领域 helper。优点是 render Module locality 好，且不扩大到通用 helper。

### 方案 C：同时移动所有剩余 helper

能让 `service.go` 更短，但会把 normalize、JSON、render 混到一个切片里，风险和审查成本偏高。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `pkg/api/doccreation/proposal_render.go`。
2. 从 `service.go` 移动 Proposal markdown/render helper。
3. 调整 imports。
4. `gofmt`。
5. 运行聚焦测试、相关包测试、server build 和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/proposal_render.go`
- 修改文件：`pkg/api/doccreation/service.go`
- 新增任务文档：`agentic/tasks/202606241932-doccreation-render-layout/`

## 接口与数据结构变更

无。函数签名、输出文案、slug 规则、diagram engine 白名单和 markdown section 算法保持不变。

## 兼容性

函数仍在 `doccreation` package 内；调用者无需修改。

## 回滚方案

如测试或构建失败，删除 `proposal_render.go`，把代码搬回 `service.go` 并恢复 imports。

## 验证方案

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/proposal_render.go`
- `rg` 检查目标函数所在文件。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- 删除可能生成的未跟踪 `server` 二进制。
- `git diff --check`
