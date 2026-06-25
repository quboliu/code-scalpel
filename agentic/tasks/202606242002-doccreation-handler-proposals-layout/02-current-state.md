# 现状分析

## 当前实现位置

`handler.go` 当前仍包含路由注册、共享辅助、协作者、Proposal、DLP、模板、Paradigm 等多个 handler 族。Proposal 相关函数分散在两个区域：

- `ListDraftProposals`、`ListProposals`、`GetProposalTrace` 位于协作者逻辑之后。
- `ApplyProposal`、`RejectProposal` 位于 DLP handler 之后。
- `SaveProposalDiagramAsset` 位于 `parseIDParam` 之后、`writeServiceError` 之前。

## Proposal 相关函数

- `ListDraftProposals`
- `ListProposals`
- `GetProposalTrace`
- `ApplyProposal`
- `RejectProposal`
- `SaveProposalDiagramAsset`

## 关键路径

- `RegisterRoutes` 注册 Draft / Document proposal 列表别名，以及 `/proposals/:id/trace`、`/diagrams`、`/apply`、`/reject`。
- handler 通过 `currentUserID`、`parseIDParam`、`writeServiceError` 处理用户、参数与错误。
- Service 层已按更细文件组织：`proposals.go`、`proposal_apply.go`、`proposal_diagrams.go`、`trace.go`。

## 已知问题

- Proposal HTTP 入口分散，局部性差。
- `SaveProposalDiagramAsset` 与共享辅助函数相邻，容易让总 handler 的结构继续变乱。
- 总 handler 文件仍有 690 行，承担太多领域入口。

## 影响上下游

- 上游路由注册保持不变。
- 下游 Service、DTO 和响应转换函数保持不变。
- 现有测试应继续通过。
