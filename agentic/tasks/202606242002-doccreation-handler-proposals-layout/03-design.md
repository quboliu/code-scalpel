# 方案设计

## 候选方案

### 方案一：只搬 `/proposals/:id/*` 路由 handler

迁移 `GetProposalTrace`、`SaveProposalDiagramAsset`、`ApplyProposal`、`RejectProposal`，保留列表 handler 在 `handler.go`。

优点：路由前缀一致。

缺点：Proposal 列表仍留在总文件中，概念阅读不完整。

### 方案二：Proposal 相关 handler 全部独立

迁移 Draft / Document proposal 列表别名，以及 Proposal trace、应用、拒绝、图资产保存。

优点：Proposal HTTP 层完整集中，局部性更好；与 `CONTEXT.md` 中 Proposal 作为主闭环编辑建议的领域概念一致。

缺点：`ListDraftProposals` 的路由在 `/drafts/:id/proposals` 下，但语义仍是 Proposal 列表。

## 最终方案

采用方案二。新增 `pkg/api/doccreation/handler_proposals.go`，集中承载 Proposal HTTP handler。`RegisterRoutes` 保持在 `handler.go`，路由声明不变。

## 实施切片

1. 创建任务文档。
2. 新增 `handler_proposals.go`，迁移六个 Proposal handler。
3. 从 `handler.go` 删除原函数。
4. `gofmt` 格式化。
5. 执行测试、构建与 diff 检查。
6. 补齐验证与交付文档，提交并推送。

## 接口与数据结构变更

无。HTTP 路由、请求 DTO、响应 DTO、Service 调用和错误处理均保持不变。

## 兼容性

所有 handler 仍是 `*Handler` 方法且处于同一包内，调用方无感知。

## 回滚方案

若验证失败，将 `handler_proposals.go` 中函数搬回 `handler.go`，删除新文件并重新格式化。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
