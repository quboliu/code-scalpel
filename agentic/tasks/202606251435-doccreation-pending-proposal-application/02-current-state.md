# 02 现状分析

## 当前实现位置

- `pkg/api/doccreation/proposal_apply.go`
  - `pendingProposalApplication` 持有 `proposal/doc/nextMarkdown`。
  - `preparePendingProposalApplicationWithDB` 负责加载 Proposal、校验 pending、加载 Document、校验 base revision、应用 patch、拒绝空 markdown。
- `pkg/api/doccreation/proposal_revision_write.go`
  - `writeAppliedProposalRevisionWithDB` 直接读取 `input.application.nextMarkdown`，再构造 `documentRevisionBody`。

## 关键路径

1. `applyPendingProposalWithTx`
2. `preparePendingProposalApplicationWithDB`
3. `findOwnedProposalWithDB`
4. `ensurePendingProposal`
5. `findOwnedDocumentWithDB`
6. base revision 比对
7. `applyProposalMarkdownPatch`
8. `writeAppliedProposalRevisionWithDB`

## 已知问题

- `preparePendingProposalApplicationWithDB` 是浅 Interface：它返回一个结构体，但准备规则仍在函数体里横向展开。
- `writeAppliedProposalRevisionWithDB` 直接读取 `nextMarkdown`，暴露 application 内部字段。
- 构造规则没有单独测试，主要靠端到端 apply 测试间接覆盖。

## 上下游影响

- 上游：人工 `ApplyProposal` 与自动应用 Proposal。
- 下游：Revision 写入、Proposal finalization、Applied Proposal result。
- 本轮不触碰 HTTP route、DTO、数据库 schema、前端代码。

## 架构判断

删除 `pendingProposalApplication` 会让 base revision 校验、patch 应用、空正文保护散回 apply 调用链；因此它有存在价值。但当前 Module Depth 不够，Interface 仍暴露 `nextMarkdown` 裸字段。应把构造规则和 revision body 输出收进 Module，提升 Locality。
