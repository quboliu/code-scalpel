# 现状分析

## 当前实现位置

Proposal apply 相关实现当前位于 `pkg/api/doccreation/service.go` 约 1412-1564 行：

- `Service.ApplyProposal`
- `Service.markOwnedProposalConflicted`
- `Service.applyPendingProposalWithTx`
- `Service.RejectProposal`

## 关键路径

1. handler 层 `ApplyProposal` 解析 user/proposal ID 后调用 `Service.ApplyProposal`。
2. `ApplyProposal` 开启事务，并调用 `applyPendingProposalWithTx`。
3. `applyPendingProposalWithTx` 校验 Proposal 属主、pending 状态和 base revision。
4. 读取 Proposal 关联的 source project、template version、diagram usages。
5. 调用 `applyProposalMarkdownPatch` 产出下一份 markdown。
6. 写入 `DocumentRevision`，更新 `Document` 当前 markdown / word count / current revision。
7. 更新 Proposal 状态为 applied 并记录 applied revision。
8. 冲突时标记 Proposal 为 conflicted；拒绝时 `RejectProposal` 标记为 rejected。

## 上下游关系

- 上游：handler、`GeneratePlan` auto apply 路径、markdown patch module。
- 下游：Document、Revision、Proposal 状态、前端 Diff 评审。
- 横向依赖：source/template/diagram metadata 回填 helper、`sameUUIDPointer`、`computeWordCount`、`mustMarshalStrings`。

## 已知问题

- Proposal apply 是一个完整的 workflow module，但目前嵌在 `service.go` 的 Generate Plan 与 Template 逻辑之间，阅读 locality 差。
- 当前只有一个实现，不适合为本次整理引入 interface；按 deletion test，interface 会增加浅 seam，不能减少调用者需要理解的状态机。
- 事务逻辑与 patch 算法已经可以分离：patch 算法在 `markdown_patch.go`，apply 文件可只负责状态机和持久化。

## 现有验证

`pkg/api/doccreation/service_test.go` 中已有以下相关测试：

- `TestApplyProposalUsesStructuredAppendSectionPatch`
- `TestApplyProposalMarksStructuredReplaceSectionConflict`
- `TestApplyProposalFallsBackToLegacyPreviewWithoutMarkdownPatch`
- `TestApplyProposalFallsBackToPlanSourceProjectIDs`

这些测试覆盖结构化 patch 应用、冲突状态、旧 Proposal fallback、Revision metadata 回填。

## ADR / 领域约束

- `CONTEXT.md` 定义 Proposal 接受后产生 Revision。
- ADR 0008 修订明确当前后端 `applyProposal` 是整体原子应用，逐块采纳需单独 P 级契约变更。本次只移动实现位置，不改变契约。
