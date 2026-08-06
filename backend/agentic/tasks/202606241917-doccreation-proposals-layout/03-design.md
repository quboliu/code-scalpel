# 方案设计

## 候选方案

### 方案 A：只移动 `ListProposals` 和 `findOwnedProposal*`

优点是改动最小。缺点是 Proposal 应用上下文 helper 仍留在 `service.go`，Proposal 相关实现仍不集中。

### 方案 B：移动 Proposal 查询和 Proposal 应用上下文 helper

把 `ListProposals`、`findOwnedProposal`、`findOwnedProposalWithDB`、`sourceProjectIDsForProposalWithDB`、`templateVersionIDForProposalWithDB`、`diagramUsagesForProposalWithDB` 移到 `proposals.go`。通用校验 helper 仍在 `service.go`。

优点是 Proposal 这一 Module 的 interface/implementation 更集中，后续排查 Proposal lifecycle 时 locality 更好。缺点是新文件仍会调用 `service.go` 中的通用校验 helper，但这是刻意保留的外部依赖，不扩大范围。

### 方案 C：同时移动 source/template/diagram 通用校验

可以让 `service.go` 更小，但这会触碰 Plan、rendering、Proposal apply 等多个方向，容易把本轮切片扩大。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `pkg/api/doccreation/proposals.go`。
2. 从 `service.go` 移动 Proposal 查询和 Proposal 应用上下文 helper。
3. 调整 `service.go` imports。
4. `gofmt`。
5. 运行聚焦测试、相关包测试、server build 和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/proposals.go`
- 修改文件：`pkg/api/doccreation/service.go`
- 新增任务文档：`agentic/tasks/202606241917-doccreation-proposals-layout/`

## 接口与数据结构变更

无。所有函数签名和错误行为保持不变。

## 兼容性

函数仍在 `doccreation` package 内；外部调用者只看到相同 package 的公开方法，内部文件移动不会改变编译期 interface。

## 回滚方案

如测试或构建失败，删除 `proposals.go`，把代码搬回 `service.go` 并恢复 imports。

## 验证方案

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/proposals.go`
- `rg` 检查目标函数所在文件。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- 删除可能生成的未跟踪 `server` 二进制。
- `git diff --check`
