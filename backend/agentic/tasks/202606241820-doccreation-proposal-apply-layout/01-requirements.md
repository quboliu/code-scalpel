# 需求分析

## 背景

`pkg/api/doccreation/service.go` 仍有 3333 行，包含 Document、Plan、Proposal、Template、DLP、渲染和 helper 等多组职责。上一轮已拆出 markdown patch 算法，但 Proposal 的应用状态机仍留在 `service.go` 中间，与 Generate Plan、Template、DLP 等逻辑混排。

Proposal Apply 是 Doc Workbench 主闭环中的关键路径：接受 Proposal 时写入 Revision，更新 Document 当前内容，并把 Proposal 状态置为 applied / conflicted / rejected。该逻辑应具备更好的文件 locality。

## 目标

- 新增 `pkg/api/doccreation/proposal_apply.go`。
- 将 `ApplyProposal`、`RejectProposal`、`applyPendingProposalWithTx`、`markOwnedProposalConflicted` 从 `service.go` 移入新文件。
- 保持 handler、方法签名、数据库写入语义、错误语义不变。
- 保持 `GeneratePlan` 的 auto apply 路径继续复用 `applyPendingProposalWithTx`。

## 非目标

- 不实现 Proposal partial apply / per-operation apply。
- 不改变 Proposal 状态机。
- 不调整 Revision 字段、数据库 schema 或模型。
- 不改变 markdown patch 应用算法。
- 不处理安全漏洞告警。

## 用户故事

作为维护 Doc Workbench 的工程师，我希望 Proposal 应用、拒绝、冲突标记和 Revision 写入集中在一个文件里，这样排查采纳失败、base revision 冲突、auto apply 或 Revision metadata 回填时，不需要在 `service.go` 中间定位。

## 输入输出

- 输入：`service.go` 中 Proposal apply 相关方法块。
- 输出：新增 `proposal_apply.go`，承载同一实现；调用点不改名。

## 影响范围

- 后端包：`pkg/api/doccreation`。
- handler：`handler.ApplyProposal` / `handler.RejectProposal` 方法调用不变。
- 内部调用：`GeneratePlan` auto apply 继续调用 `s.applyPendingProposalWithTx`。
- 测试：现有 `TestApplyProposal...` 覆盖行为。

## 约束

- 先文档、后改代码。
- 只做文件布局，不扩大到接口抽象或行为重构。
- 遵守 ADR 0008：当前 Proposal 是整体原子应用，逐块采纳是后续 P 级契约变更。
- 所有任务文档使用新加坡中文。

## 风险

- 新文件 imports 遗漏会导致编译失败。
- 若移动范围不完整，`GeneratePlan` 的 auto apply 复用路径可能断裂。
- 若误改事务逻辑，可能影响 Revision metadata、Proposal status 或 conflict 处理。

## 验收标准

- `service.go` 不再包含 `ApplyProposal`、`RejectProposal`、`applyPendingProposalWithTx`、`markOwnedProposalConflicted` 实现。
- `proposal_apply.go` 包含上述方法，函数签名不变。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
