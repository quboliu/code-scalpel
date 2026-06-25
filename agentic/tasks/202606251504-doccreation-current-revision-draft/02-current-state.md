# 02 现状分析

## 当前实现位置

- `pkg/api/doccreation/documents_revisions.go`
  - `documentRevisionBody` 负责生成 snapshots 与 Document updates。
  - `createCurrentRevisionWithDB` 负责写 Revision、补默认值、补 parent、推进 current revision。
- `pkg/api/doccreation/documents.go`
  - 创建 Document 与手动编辑路径直接组合 `revisionBody.withSnapshots(...)` 和 `revisionBody.documentUpdates(...)`。
- `pkg/api/doccreation/documents_revision_actions.go`
  - Restore / Fork 路径直接组合 Revision input 和 Document updates。
- `pkg/api/doccreation/dlp.go`
  - DLP apply 使用 markdown-only body，并直接传 `revisionBody.documentUpdates(nil)`。
- `pkg/api/doccreation/proposal_revision_write.go`
  - Proposal apply 已有 `appliedProposalRevisionDraft`，但 writer 仍把 revision input 与 document updates 作为两个参数传给 `createCurrentRevisionWithDB`。

## 关键路径

1. caller 构造 `documentRevisionBody`
2. caller 调 `body.withSnapshots(revisionSeed)`
3. caller 调 `body.documentUpdates(extra)`
4. caller 把两份结果传给 `createCurrentRevisionWithDB`
5. `createCurrentRevisionWithDB` 创建 Revision 并推进 Document 当前指针

## 已知问题

- `createCurrentRevisionWithDB` 的 Interface 暴露两份强相关数据，caller 必须记住它们应来自同一个 body。
- Proposal apply 已经有较深的 draft，但在进入 current Revision 写入时又被拆成两个参数。
- 测试覆盖了 `documentRevisionBody` 和 current pointer 推进，但没有一个 Module 直接表达「Revision input + Document updates 是同源 draft」。

## 上下游影响

- 上游：手动编辑、创建 Document、Restore、Fork、DLP apply、Proposal apply。
- 下游：Document current revision、Revision 列表、Proposal apply 结果、DLP apply 结果。
- 本轮不触碰 HTTP route、DTO、数据库 schema、前端代码。

## 架构判断

当前 `createCurrentRevisionWithDB` 是一个有价值的 Module，但 Interface 仍偏浅。Deletion test 显示：如果没有一个 draft Module，同源关系会继续散落在多个 caller；如果新增 `currentRevisionDraft`，该规则可以集中到一个 Implementation。它能提高 Locality，并让 caller 获得更小的 Interface 与更高 Leverage。
