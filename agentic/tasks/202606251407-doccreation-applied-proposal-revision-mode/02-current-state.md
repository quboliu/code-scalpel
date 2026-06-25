# 02 现状分析

## 文档信息

- Task ID: 202606251407-doccreation-applied-proposal-revision-mode
- 日期: 2026-06-25

## 1. 当前实现位置

| 文件 | 当前职责 |
| --- | --- |
| `pkg/api/doccreation/proposal_apply.go` | 人工接受 Proposal，准备 pending Proposal application |
| `pkg/api/doccreation/proposal_execution.go` | 生成 Proposal 后按 Plan apply_mode 决定是否自动应用 |
| `pkg/api/doccreation/proposal_revision_write.go` | 写入 applied Proposal Revision |
| `pkg/api/doccreation/service_proposal_apply_test.go` | 覆盖人工接受 Proposal |
| `pkg/api/doccreation/service_generation_test.go` | 覆盖自动应用 Proposal |

## 2. 当前调用链

人工确认：

1. `ApplyProposal`
2. `applyPendingProposalWithTx(tx, userID, proposalID, confirm, agent_suggestion)`
3. `writeAppliedProposalRevisionWithDB`

自动应用：

1. `executeGeneratedProposalWithDB`
2. `applyPendingProposalWithTx(tx, userID, proposalID, auto, agent_auto_apply)`
3. `writeAppliedProposalRevisionWithDB`

## 3. 关键现状

- `applyPendingProposalWithTx` 当前入参包含 `applyMode, changeKind string`。
- `appliedProposalRevisionWriteInput` 当前也包含 `applyMode, changeKind string`。
- `writeAppliedProposalRevisionWithDB` 直接把两个字符串写入 `models.DocumentRevision`。
- 只有两个合法 Proposal apply 场景：人工确认和自动应用。

## 4. 已知问题

- 两个字段必须成对出现，但 Interface 没有表达这个不变量。
- 调用方需要理解 Revision 审计字段组合。
- 未来新增 apply 场景时容易出现 `apply_mode` 和 `change_kind` 错配。

## 5. 上下游影响

### 5.1 上游

- 人工接受 Proposal 来自 HTTP handler。
- 自动应用来自 Plan `apply_mode=auto`。

### 5.2 下游

- Revision DTO 暴露 `change_kind` 与 `apply_mode`。
- 审计和测试依赖这些字段区分人工接受与自动应用。

## 6. 测试现状

- `TestApplyProposalPersistsAppliedRevisionState` 断言人工接受后 `agent_suggestion` + `confirm`。
- `TestGeneratePlanAutoAppliesGeneratedProposal` 断言自动应用后 `agent_auto_apply` + `auto`。

## 7. 现状结论

- 可新增包内私有 mode Module，集中合法组合。
- 不需要改外部 API、DTO 或 schema。
- 不需要触碰非 Proposal apply 的 Revision 写入路径。
