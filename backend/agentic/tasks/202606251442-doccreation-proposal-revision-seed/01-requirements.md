# 01 需求分析

## 背景

上一轮已将 Pending Proposal application 的准备规则收进 `newPendingProposalApplication`，并让 Revision writer 通过 `revisionBody()` 获取正文快照。当前 `proposal_revision_write.go` 仍直接拼 `models.DocumentRevision` 的 seed 字段，包括 `DocumentID`、`PatchJSON`、`SessionID`、`ProposalID`、`Summary`、`CreatedBy`。

这些字段描述的是「从已准备好的 Pending Proposal application 生成一条 Proposal Revision」的固定组合，继续由 writer 直接知道会削弱 Locality。

## 目标

- 新增包内私有 `revisionSeed(createdBy)` 方法，集中构造 Proposal apply 产生 Revision 时的 seed 字段。
- 让 `writeAppliedProposalRevisionWithDB` 不再直接知道 ProposalID / SessionID / PatchJSON / Summary 等字段组合。
- 保持 Revision 写入、Proposal finalization、Applied Proposal result、HTTP Interface、DTO 和数据库 schema 不变。
- 补充最小单测覆盖 seed 字段映射。
- 严格遵守用户纪律：不执行任何删除仓库、删除 `.git`、删除 worktree、删除远端或清仓式 Git 清理命令。

## 非目标

- 不改 `createCurrentRevisionWithDB`。
- 不改非 Proposal Revision 路径。
- 不改 Proposal apply 行为或 partial apply 语义。
- 不处理 npm audit、Node engine warning 或前端依赖告警。

## 用户故事

- 作为维护者，我希望 Proposal apply 的 Revision seed 字段由 Pending Proposal application 统一构造，避免 writer 手动拼字段时遗漏溯源信息。
- 作为调用方，我希望 writer 只消费已准备好的 application、revision body、revision context 和 mode，而不直接理解 Proposal 字段映射。

## 输入输出

- 输入：`proposal_revision_write.go` 与 `pendingProposalApplication`。
- 输出：`pendingProposalApplication.revisionSeed(createdBy)`、调用点迁移、最小测试和任务文档。

## 影响范围

- `CONTEXT.md`
- `pkg/api/doccreation/proposal_apply.go`
- `pkg/api/doccreation/proposal_revision_write.go`
- `pkg/api/doccreation/service_proposal_apply_test.go`
- `agentic/tasks/202606251442-doccreation-proposal-revision-seed/`

## 约束

- 不改公开 Interface。
- 不改数据库结构。
- 不引入跨包 Interface 或 Adapter。
- 不执行任何仓库删除、重置清理或远端删除命令。
- Commit message 的 `task:` 必须与目录名一致。

## 风险

- Revision seed 字段必须保持完全一致，尤其是 `ProposalID` 必须指向当前 Proposal。
- `CreatedBy` 仍使用当前操作者 userID，而不是 Proposal 创建者。
- writer 仍需要 Proposal 指针给 revision context 和 finalization 使用，本轮不强行消除所有局部变量。

## 验收标准

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build -o /tmp/code-scalpel-server-check ./cmd/server` 通过。
- `git diff --check` 通过。
- 真实 Chromium `/workbench/doc` console 冒烟通过。
- 提交并推送成功；工作区最终干净。
