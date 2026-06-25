# 01 需求分析

## 背景

Doc Workbench 的 Proposal apply 链路已经收拢了 patch envelope、Revision context、Revision body snapshot、Revision mode、Proposal finalization 等字段组合。当前剩余一处浅 Interface：`applyPendingProposalWithTx` 与 `writeAppliedProposalRevisionWithDB` 返回 `proposal / revision / doc` 三元组，自动应用路径再手动把三者同步到 `generatedProposalExecutionResult`。

这表示调用方必须知道「应用 Proposal 后，Proposal、Revision、Document current state 必须一起移动」这一组合约束。该约束属于 applied Proposal result 的 Implementation，不应该散落在调用方。

## 目标

- 新增包内私有 `appliedProposalResult` Module，集中表达 Proposal 应用成功后的结果三元组。
- 让 `applyPendingProposalWithTx` 与 `writeAppliedProposalRevisionWithDB` 返回单一结果 Module。
- 将自动应用路径里的手动字段搬运收敛为 `appliedProposalResult` 的方法。
- 保持 `ApplyProposal` 对外返回签名不变。
- 保持 `GeneratePlan` 对外返回签名不变。
- 补充最小单测证明 applied Proposal result 会把 proposal / doc / current revision 一起同步到 generated execution result。
- 严格遵守用户纪律：不执行任何删除仓库、删除 `.git`、删除 worktree、删除远端或清仓式 Git 清理命令。

## 非目标

- 不改变 Proposal apply 行为。
- 不新增 partial apply。
- 不修改数据库 schema。
- 不修改 HTTP Interface / DTO。
- 不处理 npm audit、Node engine warning 或前端依赖告警。

## 用户故事

- 作为维护者，我希望 Proposal 应用成功后的结果由一个 Module 表达，避免调用方手动搬运三元组时漏字段。
- 作为调用方，我希望只接收「applied Proposal result」，按场景转换成 API 返回或 GeneratePlan execution result。
- 作为验证者，我希望现有人工 apply、自动 apply、Revision 与 Proposal 状态测试继续通过。

## 输入输出

- 输入：`proposal_apply.go`、`proposal_revision_write.go`、`proposal_execution.go` 的 Proposal apply 结果链路。
- 输出：`appliedProposalResult` Module、调用点迁移、最小测试和任务文档。

## 影响范围

- `pkg/api/doccreation/proposal_apply.go`
- `pkg/api/doccreation/proposal_revision_write.go`
- `pkg/api/doccreation/proposal_execution.go`
- `pkg/api/doccreation/service_proposal_apply_test.go`
- `CONTEXT.md`
- `agentic/tasks/202606251427-doccreation-applied-proposal-result/`

## 约束

- 不改公开 Interface。
- 不改数据库结构。
- 不新建跨包 Interface 或 Adapter。
- 不执行任何仓库删除、重置清理或远端删除命令。
- Commit message 的 `task:` 必须与目录名一致。

## 风险

- `ApplyProposal` 原本错误分支返回 `proposal, nil, doc, err`，迁移时不能改变 nil / 非 nil 语义。
- 自动应用路径原本将 `result.proposal = *appliedProposal`，必须保持 proposal 值对象返回。
- `writeAppliedProposalRevisionWithDB` 仍需在 `createCurrentRevisionWithDB` 后 reload Document，保持 Document current state 准确。

## 验收标准

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build -o /tmp/code-scalpel-server-check ./cmd/server` 通过。
- `git diff --check` 通过。
- 真实 Chromium `/workbench/doc` console 冒烟通过。
- 提交并推送成功；工作区最终干净。
