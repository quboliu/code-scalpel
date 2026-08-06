# 02 现状分析

## 当前实现位置

- `pkg/api/doccreation/proposal_apply.go`
  - `pendingProposalApplication` 保存 `proposal`、`doc`、`nextMarkdown`。
  - 已提供 `revisionBody()`。
- `pkg/api/doccreation/proposal_revision_write.go`
  - `writeAppliedProposalRevisionWithDB` 仍直接构造：
    - `DocumentID: doc.ID`
    - `PatchJSON: proposal.PatchJSON`
    - `SessionID: proposal.SessionID`
    - `ProposalID: &proposal.ID`
    - `Summary: proposal.Summary`
    - `CreatedBy: input.userID`

## 关键路径

1. `applyPendingProposalWithTx`
2. `preparePendingProposalApplicationWithDB`
3. `writeAppliedProposalRevisionWithDB`
4. `proposalRevisionContextForProposalWithDB`
5. `revisionBody.withSnapshots(models.DocumentRevision{...})`
6. `createCurrentRevisionWithDB`

## 已知问题

- writer 继续理解 Proposal 字段到 Revision seed 的映射。
- Revision seed 字段映射没有独立测试，依赖 apply 端到端测试间接覆盖。
- `pendingProposalApplication` 已经知道 Proposal 与 Document，应由它提供 seed，更符合 Locality。

## 上下游影响

- 上游：人工 `ApplyProposal` 与自动应用 Proposal。
- 下游：Revision 写入、Proposal finalization、Applied Proposal result。
- 本轮不触碰 HTTP route、DTO、数据库 schema、前端代码。

## 架构判断

当前 writer 的 Interface 仍偏浅：它既要写 Revision，又要知道 Proposal 到 Revision seed 的字段映射。删除这段映射会让复杂度散到其他调用点，因此应收进 `pendingProposalApplication` Module，提高 Depth。
