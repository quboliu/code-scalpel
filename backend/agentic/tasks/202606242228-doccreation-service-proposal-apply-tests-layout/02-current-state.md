# 现状分析

## 当前实现位置

Proposal apply production implementation 位于：

- `pkg/api/doccreation/proposal_apply.go`：`ApplyProposal`、`RejectProposal` 与 `applyPendingProposalWithTx`
- `pkg/api/doccreation/markdown_patch.go`：markdown patch 应用
- `pkg/api/doccreation/handler_proposals.go`：Proposal apply / reject handler

测试当前仍位于 `pkg/api/doccreation/service_test.go`：

- `TestApplyProposalUsesStructuredAppendSectionPatch`
- `TestApplyProposalMarksStructuredReplaceSectionConflict`
- `TestApplyProposalFallsBackToLegacyPreviewWithoutMarkdownPatch`
- `TestApplyProposalFallsBackToPlanSourceProjectIDs`

## 关键路径

测试覆盖以下行为：

- 结构化 append section patch 优先于 preview markdown。
- replace section 找不到目标标题时标记 Proposal conflicted，并且不创建 Revision。
- legacy Proposal 缺少 `markdown_patch` 时仍回退到 preview markdown。
- Proposal 绑定 Plan 时，应用后的 Revision 能继承 source project、Document Template、session 和 DiagramSet usage provenance。

## 已知问题

`service_test.go` 同时承载 preview helper、template recommendation、Proposal namespace 与 apply 测试。Proposal apply 是独立 Service Interface 行为，继续留在综合文件里降低 locality。

## 影响上下游

本次只移动测试函数。同 package 下仍可复用 `newDocCreationTestDB`、`seedDocCreationProposalFixture`、`mustMarshalMap`、`mustMarshalStrings` 与 `storedStringArray`。Go test 发现机制不受文件名变更影响。

## 架构判断

`service_proposal_apply_test.go` 不是新 seam。真实 seam 仍是 `ApplyProposal` 的 Service Interface；新文件只是让 Proposal apply 测试 implementation 与 `proposal_apply.go` 更贴近，提高 locality。
