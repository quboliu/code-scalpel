# 02 现状分析

## 文档信息

- Task ID: 202606250542-doccreation-proposal-revision-context
- 需求标题: 收拢 Proposal Revision context 装配
- 日期: 2026-06-25
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/doccreation/proposal_context.go`
  - `sourceProjectIDsForProposalWithDB`
  - `templateVersionIDForProposalWithDB`
  - `diagramUsagesForProposalWithDB`
- `pkg/api/doccreation/proposal_revision_write.go`
  - `writeAppliedProposalRevisionWithDB` 分别调用上述三段 helper，并把结果塞进 Revision。
- `pkg/api/doccreation/service_proposal_apply_test.go`
  - 已覆盖 Plan fallback 到 Revision source/template/diagram。

## 2. 关键路径

1. Proposal apply 得到 next markdown。
2. Revision 写入前解析 Proposal context。
3. context 优先从 Proposal patch 读取。
4. patch 没有时 fallback 到关联 Plan。
5. validate source project / template / diagram set 可见性。
6. 写入 Revision context 字段。

## 3. 已知问题

- context 装配拆成三个 helper，caller 必须知道要按 source/template/diagram 分别取值。
- 三个 helper 各自可能查询 Plan，同一 transaction 内重复读取。
- precedence 分散在三个 helper 中，没有一个统一的 Interface 表达“Proposal Revision context”。
- 如果未来新增 context 字段，容易继续扩大 caller Interface。

## 4. 影响上下游

- 上游：Proposal patch / Plan context。
- 下游：Revision 历史、Revision DTO、Space export、审计与前端显示。
- 外部 API：不应变化。

## 5. Explore 结论

使用 `improve-codebase-architecture` 的语言看，这里是 Shallow Module：三个小 helper 让 Implementation 看似拆开，但 caller 仍必须掌握三段上下文如何组合成 Revision。Deletion test 显示，如果删除这些 helper，复杂度会散回 Revision 写入 caller；如果合并成一个 `proposalRevisionContext` Module，Interface 更小，Leverage 与 Locality 更高。

本环境未使用 Explore subagent，因为当前工具规则没有用户显式授权子代理；改为本地搜索与文件阅读。
