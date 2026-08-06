# 02 现状分析

## 文档信息

- Task ID: 202606251352-doccreation-proposal-revision-context-fields
- 日期: 2026-06-25

## 1. 当前实现位置

| 文件 | 当前职责 |
| --- | --- |
| `pkg/api/doccreation/proposal_apply.go` | 准备 pending Proposal application，校验 pending/base revision，并计算 next markdown |
| `pkg/api/doccreation/proposal_context.go` | 从 Proposal PatchJSON 和 Plan fallback 解析 source/template/diagram context |
| `pkg/api/doccreation/proposal_revision_write.go` | 创建新的 Document Revision，更新 Proposal applied 状态 |
| `pkg/api/doccreation/service_proposal_apply_test.go` | 覆盖 Proposal apply、conflict、context fallback 和 patch context 优先 |

## 2. 当前调用链

1. `ApplyProposal`
2. `applyPendingProposalWithTx`
3. `preparePendingProposalApplicationWithDB`
4. `writeAppliedProposalRevisionWithDB`
5. `proposalRevisionContextForProposalWithDB`
6. `createCurrentRevisionWithDB`
7. `markProposalAppliedWithDB`

## 3. 关键现状

- `proposalRevisionContextForProposalWithDB` 已经完成 context 解析和权限验证。
- `proposalRevisionContext` 当前字段：
  - `sourceProjectIDs []string`
  - `documentTemplateVersionID *uuid.UUID`
  - `diagramUsages string`
- `writeAppliedProposalRevisionWithDB` 仍直接读取这些字段，自己组装 Revision 的对应字段。
- 搜索结果显示只有 `proposal_revision_write.go` 直接消费这些 context 字段。

## 4. 已知问题

- `proposalRevisionContext` 的 Interface 缺少“把自己应用到 Revision”的行为，Depth 不足。
- Revision write Module 需要知道 context 的存储格式，例如 `sourceProjectIDs` 需要 `mustMarshalStrings`。
- context 字段增加时，需要同时改 context 解析和 write 映射，Locality 分散。

## 5. 上下游影响

### 5.1 上游

- Proposal PatchJSON 可能含 source/template/diagram metadata。
- Plan 作为 fallback，填补旧 Proposal 或缺失 PatchJSON 的上下文。

### 5.2 下游

- Revision 列表和详情 DTO 读取 `DocumentRevision` 字段。
- 审计与前端展示依赖 Revision metadata。

## 6. 测试现状

- `TestApplyProposalFallsBackToPlanSourceProjectIDs` 覆盖 Plan fallback。
- `TestApplyProposalPrefersPatchContextOverPlanContext` 覆盖 Patch context 优先。
- `TestApplyProposalPersistsAppliedRevisionState` 覆盖 applied status、revision parent、apply mode。

## 7. 现状结论

- 可实施小切片：在 `proposalRevisionContext` 上增加 Revision metadata 写入方法。
- 不需要引入新的外部 seam 或 Adapter。
- 不需要改数据库 schema 或 HTTP Interface。
