# 现状分析

## 当前实现位置

Proposal preview production implementation 位于：

- `pkg/api/doccreation/proposal_render.go`：`renderProposalPreview`、`renderProposalSectionMarkdown`、`renderTemplateMarkdown`、`renderSourceScope` 与图表 markdown 渲染 helper。
- `pkg/api/doccreation/plans.go`：Plan 生成 Proposal 时调用 preview 渲染。
- `pkg/api/doccreation/proposal_apply.go`：Proposal 被采纳时使用 preview / markdown patch 结果生成 Revision。

测试当前仍位于 `pkg/api/doccreation/service_test.go`：

- `TestOperationTypeForIntent`
- `TestRenderProposalPreviewPreservesAppendBase`
- `TestRenderProposalPreviewReplaceDocumentIncludesTraceNotice`
- `TestRenderProposalPreviewIncludesSourceScope`
- `TestRenderProposalPreviewUsesDocumentTemplate`

## 关键路径

这些测试覆盖以下行为：

- operation intent 到 Proposal operation type 的映射。
- append section preview 必须保留 Document 当前 markdown。
- replace document preview 必须包含创作目标、证据与过程说明。
- preview 必须根据 Plan 中的 source project 数量渲染来源范围。
- preview 使用 Document Template 与 DiagramSet 参考时，必须渲染模板正文、图表草案和生成上下文。

## 已知问题

`service_test.go` 同时承载基础 helper、preview、source/evidence、template recommendation、Proposal namespace 等测试。preview 是 `proposal_render.go` 的明确 implementation 关注点，继续留在综合文件中降低 locality。

## 影响上下游

本次只移动测试函数。同 package 下 helper 与私有类型仍可见；Go test 发现机制不受文件名变更影响。由于不修改 production implementation，Document / Plan / Proposal / Revision 的行为不变。

## 架构判断

`service_preview_test.go` 不是新 seam。真实测试面仍是 `proposal_render.go` 暴露给同 package 的 preview helper Interface；新文件只是把测试与 implementation 放到更接近的位置，提高 locality 和后续维护时的检索 leverage。
