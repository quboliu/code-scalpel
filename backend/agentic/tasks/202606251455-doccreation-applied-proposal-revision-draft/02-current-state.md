# 02 现状分析

## 当前实现位置

- `pkg/api/doccreation/proposal_apply.go`
  - `pendingProposalApplication.revisionBody()` 返回 Revision body。
  - `pendingProposalApplication.revisionSeed(createdBy)` 返回 Proposal Revision seed。
  - `appliedProposalRevisionMode.withRevisionMode` 设置 apply mode / change kind。
- `pkg/api/doccreation/proposal_context.go`
  - `proposalRevisionContext.withRevisionMetadata` 设置 source project、template version、diagram usages。
- `pkg/api/doccreation/proposal_revision_write.go`
  - writer 内联组合 seed、body、mode、context。

## 关键路径

1. `writeAppliedProposalRevisionWithDB`
2. `proposalRevisionContextForProposalWithDB`
3. `application.revisionBody()`
4. `application.revisionSeed(userID)`
5. `body.withSnapshots(seed)`
6. `revisionMode.withRevisionMode(...)`
7. `revisionContext.withRevisionMetadata(...)`
8. `createCurrentRevisionWithDB`

## 已知问题

- writer 仍暴露 Revision draft 的组合顺序。
- document updates 与 revision input 都来自同一个 body，但 writer 需要手动维护这个隐含关系。
- 当前测试覆盖各小 Module，但没有覆盖「draft 一次性组合」的规则。

## 上下游影响

- 上游：Pending Proposal application、Revision context、Revision mode。
- 下游：Revision 写入、Proposal finalization、Applied Proposal result。
- 本轮不触碰 HTTP route、DTO、数据库 schema、前端代码。

## 架构判断

当前 writer 的 Module 仍偏浅：它知道过多 Revision 组装细节。删除这些 helper 后复杂度会散开，因此 helper 有价值；但组合顺序本身也应成为一个更深的 Module。`appliedProposalRevisionDraft` 可以把 writer 的 Interface 缩小为 `revisionInput(context, mode)` 与 `documentUpdates()`。
