# 01 需求分析

## 背景

Doc Workbench 的 Proposal apply 链路已收拢 Pending Proposal application、Proposal Revision seed、Revision body、Revision context、Revision mode 等概念。但 `writeAppliedProposalRevisionWithDB` 仍直接表达这些 Module 的组合顺序：

```go
revisionContext.withRevisionMetadata(input.revisionMode.withRevisionMode(revisionBody.withSnapshots(input.application.revisionSeed(input.userID))))
```

这让 writer 继续知道「seed + body + mode + context」的叠加顺序，以及 document updates 应从同一个 body 派生。该组合应成为一个更深的包内 Module。

## 目标

- 新增包内私有 `appliedProposalRevisionDraft` Module，集中表达 Proposal apply 写 Revision 前的 draft。
- 让 `writeAppliedProposalRevisionWithDB` 只通过 draft 生成 `models.DocumentRevision` 和 document updates。
- 保持 Revision 字段、Proposal finalization、Applied Proposal result、HTTP Interface、DTO 和数据库 schema 不变。
- 补充最小单测覆盖 draft 会组合 seed、body、mode、context 和 document updates。
- 严格遵守用户纪律：不执行任何删除仓库、删除 `.git`、删除 worktree、删除远端或清仓式 Git 清理命令。

## 非目标

- 不改 `createCurrentRevisionWithDB`。
- 不改非 Proposal Revision 路径。
- 不改 Proposal apply 行为或 partial apply 语义。
- 不处理 npm audit、Node engine warning 或前端依赖告警。

## 用户故事

- 作为维护者，我希望 Proposal apply Revision 的组合顺序集中在一个 Module 中，避免 writer 手动嵌套多个 helper 时顺序出错。
- 作为调用方，我希望 writer 只负责事务编排和持久化，而不是理解 Revision seed/body/mode/context 的组合细节。

## 输入输出

- 输入：`proposal_revision_write.go` 中的 Revision input 构造。
- 输出：`appliedProposalRevisionDraft` Module、调用点迁移、最小测试和任务文档。

## 影响范围

- `CONTEXT.md`
- `pkg/api/doccreation/proposal_apply.go`
- `pkg/api/doccreation/proposal_revision_write.go`
- `pkg/api/doccreation/service_proposal_apply_test.go`
- `agentic/tasks/202606251455-doccreation-applied-proposal-revision-draft/`

## 约束

- 不改公开 Interface。
- 不改数据库结构。
- 不引入跨包 Interface 或 Adapter。
- 不执行任何仓库删除、重置清理或远端删除命令。
- Commit message 的 `task:` 必须与目录名一致。

## 风险

- seed/body/mode/context 的叠加顺序必须保持不变。
- document updates 必须继续来自同一个 Revision body。
- writer 仍需要拿到 Revision body 对应的 document updates，本轮不能丢失 word count 和 content 更新。

## 验收标准

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build -o /tmp/code-scalpel-server-check ./cmd/server` 通过。
- `git diff --check` 通过。
- 真实 Chromium `/workbench/doc` console 冒烟通过。
- 提交并推送成功；工作区最终干净。
