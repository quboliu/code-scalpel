# 现状分析

## 领域语义

`CONTEXT.md` 中定义：

- Proposal：AI 针对某个 Document 生成的一次编辑建议，接受后产生新 Revision。
- Plan：创作意图规格，包含源项目、模板、输出语言、web 策略。
- Context attachment / Composer 上下文解析：后端按 kind/id 将 `@` 引用解析成 agent 可消费上下文。

本任务触及的是 Proposal 应用到 Revision 时的元数据继承，不改这些领域概念。

## ADR 约束

- ADR 0011：写作范式版本绑定和 Revision 历史分离。Proposal apply 需要保留当次使用的 `DocumentTemplateVersionID`。
- ADR 0015：Composer `@` 引用走结构化上下文。Proposal patch 和 Plan fallback 是当前后端消费这些上下文的落地之一。

## 当前实现

`pkg/api/doccreation/proposals.go` 当前包含：

- `ListProposals`
- `findOwnedProposal`
- `findOwnedProposalWithDB`
- `sourceProjectIDsForProposalWithDB`
- `templateVersionIDForProposalWithDB`
- `diagramUsagesForProposalWithDB`

后三个函数实际只被 `proposal_apply.go` 的 `applyPendingProposalWithTx` 调用，用于写入新 Revision 前推导：

- `SourceProjectIDs`
- `DocumentTemplateVersionID`
- `DiagramUsages`

## 当前问题

`proposals.go` 的 Module Interface 对维护者暗示“Proposal 列表/查找”，但 Implementation 混入了 apply 阶段的 context 推导。删除测试看，若删除这些函数，复杂度不会消失，会回到 `proposal_apply.go` 附近。因此它们值得作为 apply context 的内部 Module 保留，只是 Seam 位置不应在列表查询文件。

## 上下游

- 上游：Proposal patch JSON、Plan fallback、source project/template/diagram validation。
- 下游：`applyPendingProposalWithTx` 创建 `DocumentRevision`。
