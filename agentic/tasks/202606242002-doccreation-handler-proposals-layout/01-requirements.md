# 需求分析

## 背景

`pkg/api/doccreation/handler.go` 已拆出 Document、Plan、Preset、Comment 等 handler 文件，但 Proposal 相关 HTTP handler 仍分散在总文件多个区域。根据 `CONTEXT.md`，Proposal 是文档创作主闭环中的编辑建议，和 Doc Workbench 的 Diff 评审、应用、拒绝、trace 与图资产保存直接相关。

## 目标

- 将 Proposal 相关 HTTP handler 从 `handler.go` 迁移到独立文件。
- 保持 Proposal 列表、trace、应用、拒绝和图资产保存的路由行为不变。
- 继续降低 `handler.go` 的概念密度和阅读成本。

## 非目标

- 不修改 Proposal 状态机。
- 不实现 operation-level partial apply。
- 不修改 Proposal、Revision、DiagramSet 或 trace 的业务逻辑。
- 不调整路由注册、DTO 或 Service 调用契约。

## 用户故事

作为维护者，我希望 Proposal 的列表、trace、应用、拒绝和图资产保存入口集中在一个文件中，这样排查 Diff 评审和 Proposal 生命周期时，可以沿一个局部文件阅读 HTTP 层行为。

## 输入输出

- 输入：`handler.go` 中的 `ListDraftProposals`、`ListProposals`、`GetProposalTrace`、`ApplyProposal`、`RejectProposal`、`SaveProposalDiagramAsset`。
- 输出：新增 `handler_proposals.go`，并从 `handler.go` 删除上述函数。

## 影响范围

- `pkg/api/doccreation/handler.go`
- `pkg/api/doccreation/handler_proposals.go`
- 本任务文档目录

## 约束

- 只做同包机械搬迁。
- `RegisterRoutes` 不变。
- 先落任务文档，再改代码。
- 验证范围与前序 handler 拆分保持一致。

## 风险

- Proposal handler 当前分散在两个区域，搬迁时可能遗漏 `SaveProposalDiagramAsset`。
- `GetProposalTrace` 组装 steps / events / edges，搬迁后仍依赖同包响应转换函数，必须保持原样。
- `SaveProposalDiagramAsset` 当前靠近共享辅助函数，删除时需避免误动 `currentUserID`、`parseIDParam`、`writeServiceError`。

## 验收标准

- 六个 Proposal handler 只存在于 `handler_proposals.go`。
- `RegisterRoutes` 未发生行为变更。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
